"""Disc images stored as compressed blocks: .cso for the PSP and PS2, .ciso and .gcz for the GameCube and Wii,
.wbfs for the Wii, .wia and .rvz for the GameCube.

The last two follow Dolphin's docs/WiaAndRvz.md.
"""

import bz2
from array import array
from itertools import accumulate
from typing import IO

from .unpack import UnsupportedFile, block_file, inflate, lzma_decoder, lzma_filter, unzstd

GCZ_MAGIC = b"\x01\xc0\x0b\xb1"
CISO_HEADER_SIZE = 0x8000
WII_DISC_SIZE = 143_432 * 2 * 0x8000  # with two layers


def plain_image(file: IO[bytes]) -> IO[bytes]:
    """The disc as a plain image. A file that is not compressed is given back as it is."""
    file.seek(0)
    head = file.read(8)
    if head[:4] == b"CISO":  # two formats start with this
        return _cso(file) if int.from_bytes(head[4:], "little") in (0, 0x18) else _ciso(file)
    if head[:4] == b"WBFS":
        return _wbfs(file)
    if head[:4] == GCZ_MAGIC:
        return _gcz(file)
    if head[:4] in (b"WIA\x01", b"RVZ\x01"):
        return _rvz(file, is_rvz=head.startswith(b"RVZ"))
    return file


def _read(file: IO[bytes], offset: int, size: int) -> bytes:
    file.seek(offset)
    data = file.read(size)
    if len(data) < size:
        raise EOFError
    return data


def _little(data: bytes) -> int:
    return int.from_bytes(data, "little")


def _big(data: bytes, offset: int, size: int = 4) -> int:
    return int.from_bytes(data[offset : offset + size], "big")


def _cso(file: IO[bytes]) -> IO[bytes]:
    header = _read(file, 0, 0x18)
    size, block_size, version, shift = _little(header[8:16]), _little(header[16:20]), header[20], header[21]
    if version > 1:
        raise UnsupportedFile
    if not block_size:
        raise ValueError("block size")

    def load(number: int) -> bytes:
        entries = _read(file, 0x18 + number * 4, 8)
        first, last = _little(entries[:4]), _little(entries[4:])
        start, end = ((entry & 0x7FFFFFFF) << shift for entry in (first, last))
        if not start <= end <= start + 2 * block_size + (1 << shift):
            raise ValueError("block")
        data = _read(file, start, min(end - start, block_size) if first >> 31 else end - start)
        return data if first >> 31 else inflate(data, block_size)

    return block_file(size, block_size, load)


def _ciso(file: IO[bytes]) -> IO[bytes]:
    header = _read(file, 0, CISO_HEADER_SIZE)
    block_size, used = _little(header[4:8]), header[8:]
    places = [0, *accumulate(used)]  # only the blocks in use are stored

    def load(number: int) -> bytes:
        if not used[number]:
            return bytes(block_size)
        file.seek(CISO_HEADER_SIZE + places[number] * block_size)
        return file.read(block_size).ljust(block_size, b"\0")

    return block_file((used.rfind(1) + 1) * block_size, block_size, load)


def _wbfs(file: IO[bytes]) -> IO[bytes]:
    """Made for hard disks with many games, but as a file it holds one."""
    header = _read(file, 0, 12)
    sector_size, block_size = 1 << header[8], 1 << header[9]
    end = file.seek(0, 2)

    def load(number: int) -> bytes:
        place = _big(_read(file, sector_size + 0x100 + number * 2, 2), 0, 2) * block_size
        if not place:
            return bytes(block_size)
        if place >= end:  # the rest is in a second file
            raise UnsupportedFile
        file.seek(place)
        return file.read(block_size).ljust(block_size, b"\0")

    return block_file(WII_DISC_SIZE, block_size, load)


def _gcz(file: IO[bytes]) -> IO[bytes]:
    header = _read(file, 0, 32)
    packed_size, size, block_size, blocks = (
        _little(header[start:end]) for start, end in ((8, 16), (16, 24), (24, 28), (28, 32))
    )
    data_start = 32 + blocks * 12  # after an offset and a checksum for each block

    def offset(number: int) -> int:
        return _little(_read(file, 32 + number * 8, 8)) if number < blocks else packed_size

    def load(number: int) -> bytes:
        entry = offset(number)
        start, end = entry & (1 << 63) - 1, offset(number + 1) & (1 << 63) - 1
        if not start <= end <= start + 2 * block_size:
            raise ValueError("block")
        data = _read(file, data_start + start, end - start)
        return data if entry >> 63 else inflate(data[2:], block_size)  # without the zlib header

    return block_file(size, block_size, load)


def _rvz(file: IO[bytes], is_rvz: bool) -> IO[bytes]:
    head = _read(file, 0x48, 0xDC)
    size = _big(_read(file, 0x24, 8), 0, 8)
    kind, compression, chunk_size = _big(head, 0), _big(head, 4), _big(head, 12)
    raw_areas, groups = _big(head, 0xB4), _big(head, 0xC4)
    if kind != 1 or raw_areas != 1:  # not a GameCube disc
        raise UnsupportedFile
    settings = head[0xD5 : 0xD5 + head[0xD4]]

    def unpack(data: bytes, size: int) -> bytes:
        if compression == 0:
            return data
        if compression == 2:
            return bz2.BZ2Decompressor().decompress(data, size)
        if compression in (3, 4):
            return lzma_decoder(lzma_filter(settings)).decompress(data, size)
        if compression == 5 and is_rvz:
            return unzstd(data, size)
        raise UnsupportedFile

    entry_size = 12 if is_rvz else 8
    table = unpack(_read(file, _big(head, 0xC8, 8), _big(head, 0xD0)), groups * entry_size)
    area = unpack(_read(file, _big(head, 0xB8, 8), _big(head, 0xC0)), 24)
    first_group = _big(area, 16)

    def load(number: int) -> bytes:
        wanted = min(chunk_size, size - number * chunk_size)
        place = (first_group + number) * entry_size
        start, stored, packed = (_big(table, place + offset) for offset in (0, 4, 8))
        if place + entry_size > len(table):
            raise IndexError
        is_compressed, stored = (stored >> 31, stored & 0x7FFFFFFF) if is_rvz else (1, stored)
        if stored > 2 * chunk_size:
            raise ValueError("block")
        if not stored:
            data = bytes(wanted)
        else:
            packed = packed if is_rvz else 0
            data = _read(file, start * 4, stored)
            if is_compressed:
                data = unpack(data, packed or wanted)
            if packed:
                data = _without_padding_codes(data[:packed], number * chunk_size, wanted)
        return head[0x10:0x90] + data[0x80:] if number == 0 else data

    return block_file(size, chunk_size, load)


def _without_padding_codes(data: bytes, offset: int, size: int) -> bytes:
    """Undoes "RVZ packing", which stores the random filling on a disc as the numbers that produce it."""
    result = bytearray()
    place = 0
    while place < len(data) and len(result) < size:
        length = _big(data, place)
        is_filling, length = length >> 31, min(length & 0x7FFFFFFF, size - len(result))
        place += 4
        if is_filling:
            result += _filling(data[place : place + 68], (offset + len(result)) % 0x8000, length)
            place += 68
        else:
            result += data[place : place + length]
            place += length
    return bytes(result)


def _filling(seed: bytes, skip: int, size: int) -> bytes:
    state = array("L", (_big(seed, index * 4) for index in range(17)))
    for i in range(17, 521):
        state.append((state[i - 17] << 23 ^ state[i - 16] >> 9 ^ state[i - 1]) & 0xFFFFFFFF)

    def advance() -> None:
        for i in range(521):
            state[i] ^= state[i + 489 if i < 32 else i - 32]

    for _ in range(4):
        advance()
    result = bytearray()
    while len(result) < skip + size:
        for word in state:
            result += bytes((word >> 24, word >> 18 & 0xFF, word >> 8 & 0xFF, word & 0xFF))
        advance()
    return bytes(result[skip : skip + size])
