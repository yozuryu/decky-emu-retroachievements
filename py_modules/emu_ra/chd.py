"""Reads .chd files, version 5, as written by MAME's chdman since 2012.

A CHD is cut into "hunks". Each is compressed on its own, and a map, itself compressed, says where each one is.
"""

import lzma
from array import array
from collections.abc import Callable, Iterator
from typing import IO

from . import flac
from .bits import Bits
from .unpack import UnsupportedFile, block_file, inflate, lzma_decoder, unzstd

HEADER_SIZE = 124
CD_FRAME_SIZE = 2448  # a raw sector of 2352 bytes, then 96 of subcode
CD_SECTOR_SIZE = 2352
SUBCODE_SIZE = 96
CD_SYNC = b"\0" + b"\xff" * 10 + b"\0"
MAX_METADATA = 1000

# How a hunk is stored: with one of the file's four methods, or one of these.
PLAIN, SAME_AS, IN_PARENT, REPEAT_FEW, REPEAT_MANY, SAME_AS_LAST, SAME_AS_NEXT = range(4, 11)


class Chd:
    def __init__(self, file: IO[bytes]) -> None:
        self._file = file
        header = self._read(0, HEADER_SIZE)
        if not header.startswith(b"MComprHD"):
            raise ValueError("not a CHD")
        if _big(header[12:16]) != 5:
            raise UnsupportedFile
        self._methods = [header[start : start + 4] for start in range(16, 32, 4)]
        self._map_start = _big(header[40:48])
        self._metadata_start = _big(header[48:56])
        self._hunk_size = _big(header[56:60])
        self.unit_size = _big(header[60:64])
        size = _big(header[32:40])
        self.data = block_file(size, self._hunk_size, self._hunk)
        hunks = -(-size // self._hunk_size)
        self._kinds, self._places, self._sizes = self._read_map(hunks)

    def metadata(self) -> Iterator[tuple[bytes, bytes]]:
        place = self._metadata_start
        for _ in range(MAX_METADATA):
            if not place:
                return
            head = self._read(place, 16)
            yield head[:4], self._read(place + 16, _big(head[5:8]))
            place = _big(head[8:16])

    def _read(self, offset: int, size: int) -> bytes:
        self._file.seek(offset)
        data = self._file.read(size)
        if len(data) < size:
            raise EOFError
        return data

    def _read_map(self, hunks: int) -> tuple[bytearray, "array[int]", "array[int]"]:
        """For each hunk: how it is stored, where, and in how many bytes."""
        if self._methods[0] == bytes(4):  # nothing is compressed
            places = array("Q", (_big(entry) for entry in _split(self._read(self._map_start, hunks * 4), 4)))
            return bytearray([PLAIN]) * hunks, array("Q", (place * self._hunk_size for place in places)), array("Q")

        head = self._read(self._map_start, 16)
        bits = Bits(self._read(self._map_start + 16, _big(head[:4])))
        kinds = _read_kinds(bits, hunks)

        place = _big(head[4:10])
        size_bits, same_bits, parent_bits = head[12:15]
        places, sizes = array("Q", bytes(8 * hunks)), array("Q", bytes(8 * hunks))
        same = 0
        for number, kind in enumerate(kinds):
            if kind <= PLAIN:
                size = self._hunk_size if kind == PLAIN else bits.read(size_bits)
                bits.read(16)  # a checksum
                places[number], sizes[number] = place, size
                place += size
            elif kind in (SAME_AS, SAME_AS_LAST, SAME_AS_NEXT):
                same = bits.read(same_bits) if kind == SAME_AS else same + (kind == SAME_AS_NEXT)
                places[number] = same
                kinds[number] = SAME_AS
            elif kind == IN_PARENT:
                bits.read(parent_bits)
        return kinds, places, sizes

    def _hunk(self, number: int) -> bytes:
        kind, place = self._kinds[number], self._places[number]
        if kind == SAME_AS:
            number = place
            kind, place = self._kinds[number], self._places[number]
        if kind == PLAIN:
            return self._read(place, self._hunk_size) if place else bytes(self._hunk_size)
        if kind > PLAIN:  # the rest of the data is in another file
            raise UnsupportedFile
        return _unpack(self._methods[kind], self._read(place, self._sizes[number]), self._hunk_size)


def _big(data: bytes) -> int:
    return int.from_bytes(data, "big")


def _split(data: bytes, size: int) -> Iterator[bytes]:
    return (data[start : start + size] for start in range(0, len(data), size))


def _read_kinds(bits: Bits, hunks: int) -> bytearray:
    next_code = _huffman(_tree_by_repeats(bits, 16, 4), 8, bits)
    kinds = bytearray()
    last = 0
    while len(kinds) < hunks:
        code = next_code()
        if code == REPEAT_FEW:
            kinds += bytes([last]) * (3 + next_code())
        elif code == REPEAT_MANY:
            high = next_code()
            kinds += bytes([last]) * (19 + (high << 4) + next_code())
        else:
            last = code
            kinds.append(code)
    return kinds[:hunks]


def _unpack(method: bytes, data: bytes, size: int) -> bytes:
    unpack = {b"zlib": inflate, b"lzma": _unlzma, b"zstd": unzstd, b"huff": _unhuffman, b"flac": _unflac}.get(method)
    if unpack:
        return unpack(data, size)
    unpack = {b"cdzl": inflate, b"cdlz": _unlzma, b"cdzs": unzstd}.get(method)
    if unpack:
        return _unpack_cd(unpack, data, size)
    if method == b"cdfl":
        sectors = flac.decode(data, size // CD_FRAME_SIZE * CD_SECTOR_SIZE)
        return b"".join(sector + bytes(SUBCODE_SIZE) for sector in _split(sectors, CD_SECTOR_SIZE))
    raise UnsupportedFile  # video


def _unlzma(data: bytes, size: int) -> bytes:
    filter = {"id": lzma.FILTER_LZMA1, "dict_size": max(size, 4096), "lc": 3, "lp": 0, "pb": 2}
    return lzma_decoder(filter).decompress(data, size)


def _unflac(data: bytes, size: int) -> bytes:
    samples = flac.decode(data[1:], size)
    if data[:1] == b"B":
        return samples
    swapped = bytearray(samples)
    swapped[::2], swapped[1::2] = samples[1::2], samples[::2]
    return bytes(swapped)


def _unhuffman(data: bytes, size: int) -> bytes:
    bits = Bits(data)
    next_code = _huffman(_tree_by_huffman(bits, 256), 16, bits)
    return bytes(next_code() for _ in range(size))


def _unpack_cd(unpack: Callable[[bytes, int], bytes], data: bytes, size: int) -> bytes:
    """A hunk of CD frames. The error correction codes and the subcode are left as zeros, since RA hashes neither."""
    frames = size // CD_FRAME_SIZE
    flags = (frames + 7) // 8  # one bit per frame, set if its sync bytes and codes were left out
    start = flags + (2 if size < 65536 else 3)
    packed = _big(data[flags:start])
    sectors = unpack(data[start : start + packed], frames * CD_SECTOR_SIZE)
    result = bytearray()
    for number, sector in enumerate(_split(sectors, CD_SECTOR_SIZE)):
        result += CD_SYNC + sector[12:] if data[number // 8] >> number % 8 & 1 else sector
        result += bytes(SUBCODE_SIZE)
    return bytes(result)


def _huffman(lengths: list[int], longest: int, bits: Bits) -> Callable[[], int]:
    """Gives the next code, for a tree described by the length of each code."""
    table = [(0, 0)] * (1 << longest)
    place = 0
    for length in range(longest, 0, -1):  # the longest codes have the lowest values
        width = 1 << longest - length
        for code, code_length in enumerate(lengths):
            if code_length == length:
                table[place : place + width] = [(code, length)] * width
                place += width
    if place > 1 << longest:
        raise ValueError("Huffman tree")

    def next_code() -> int:
        code, length = table[bits.peek(longest)]
        if not length:
            raise ValueError("Huffman code")
        bits.skip(length)
        return code

    return next_code


def _tree_by_repeats(bits: Bits, codes: int, width: int) -> list[int]:
    lengths: list[int] = []
    while len(lengths) < codes:
        length = bits.read(width)
        repeats = 1
        if length == 1:  # a second 1 stands for itself, anything else is repeated
            length = bits.read(width)
            repeats = 1 if length == 1 else bits.read(width) + 3
        lengths += [length] * repeats
    if len(lengths) != codes:
        raise ValueError("Huffman tree")
    return lengths


def _tree_by_huffman(bits: Bits, codes: int) -> list[int]:
    small = [bits.read(3)]
    small += [0] * bits.read(3)
    while len(small) < 24:
        length = bits.read(3)
        if length == 7:
            break
        small.append(length)
    next_code = _huffman(small, 6, bits)

    lengths: list[int] = []
    while len(lengths) < codes:
        code = next_code()
        if code:
            lengths.append(code - 1)
            continue
        repeats = bits.read(3) + 2
        if repeats == 9:
            repeats += bits.read((codes - 9).bit_length())
        lengths += [lengths[-1] if lengths else 0] * repeats
    return lengths[:codes]
