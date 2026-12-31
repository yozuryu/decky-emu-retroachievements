"""Finds the files in a .7z archive and decompresses them, following 7-Zip's DOC/7zFormat.txt.

Reads archives made with 7-Zip's usual methods. Others, such as PPMd or a password, are not supported.
"""

import bz2
import lzma
from collections.abc import Iterator
from dataclasses import dataclass
from typing import IO

from .unpack import MAX_SIZE, UnsupportedFile, lzma_decoder, lzma_filter, stream_file

MAGIC = b"7z\xbc\xaf\x27\x1c"
HEADER_SIZE = 32
CHUNK_SIZE = 1 << 20
COPY, LZMA2, LZMA, BZIP2 = b"\x00", b"\x21", b"\x03\x01\x01", b"\x04\x02\x02"

END, HEADER, _, _, STREAMS, FILES, PACKED, FOLDERS, SUBSTREAMS, SIZES, CHECKSUMS = range(11)
FOLDER, FOLDER_SIZES, FILE_COUNTS, EMPTY_STREAMS = range(11, 15)
NAMES, PACKED_HEADER = 0x11, 0x17


@dataclass
class _Folder:
    """Some of the files in the archive, compressed together."""

    method: bytes
    settings: bytes
    start: int = 0
    packed_size: int = 0
    size: int = 0
    has_checksum: bool = False


@dataclass(frozen=True)
class Entry:
    name: str
    size: int
    folder: _Folder
    offset: int  # in the folder's data


class SevenZip:
    def __init__(self, file: IO[bytes]) -> None:
        self._file = file
        head = file.read(HEADER_SIZE)
        if not head.startswith(MAGIC):
            raise ValueError("not a 7z")
        start, size = _little(head[12:20]), _little(head[20:28])
        file.seek(HEADER_SIZE + start)
        header = _Header(self._limited(file.read(min(size, MAX_SIZE)), size))
        kind = header.byte()
        while kind == PACKED_HEADER:
            folder, _ = header.streams()[0]
            header = _Header(self._limited(b"".join(self._decompress(folder)), folder.size))
            kind = header.byte()
        self.entries = header.entries() if kind == HEADER else []

    def open(self, entry: Entry) -> IO[bytes]:
        return stream_file(lambda: _part(self._decompress(entry.folder), entry.offset, entry.size))

    def _limited(self, data: bytes, size: int) -> bytes:
        if len(data) != size:
            raise EOFError
        return data

    def _decompress(self, folder: _Folder) -> Iterator[bytes]:
        decoder: bz2.BZ2Decompressor | lzma.LZMADecompressor | None = None
        if folder.method == BZIP2:
            decoder = bz2.BZ2Decompressor()
        elif folder.method in (LZMA, LZMA2):
            decoder = lzma_decoder(lzma_filter(folder.settings))
        elif folder.method != COPY:
            raise UnsupportedFile

        place, end, left = folder.start, folder.start + folder.packed_size, folder.size
        while left > 0:
            data = b""
            if decoder is None or decoder.needs_input:
                self._file.seek(place)
                data = self._file.read(min(CHUNK_SIZE, end - place))
                place += len(data)
                if not data:
                    raise EOFError
            chunk = decoder.decompress(data, min(CHUNK_SIZE, left)) if decoder else data
            left -= len(chunk)
            yield chunk


def _little(data: bytes) -> int:
    return int.from_bytes(data, "little")


def _part(chunks: Iterator[bytes], start: int, size: int) -> Iterator[bytes]:
    end = start + size
    place = 0
    for chunk in chunks:
        if place >= end:
            return
        yield chunk[max(0, start - place) : end - place]
        place += len(chunk)


class _Header:
    def __init__(self, data: bytes) -> None:
        self._data = data
        self._place = 0

    def take(self, size: int) -> bytes:
        data = self._data[self._place : self._place + size]
        if len(data) < size:
            raise EOFError
        self._place += size
        return data

    def byte(self) -> int:
        return self.take(1)[0]

    def number(self) -> int:
        first = self.byte()
        extra = 8 - (first ^ 0xFF).bit_length()  # as many as there are ones at the start
        return _little(self.take(extra)) + ((first & 0x7F >> extra) << 8 * extra)

    def numbers(self, count: int) -> list[int]:
        return [self.number() for _ in range(count)]

    def flags(self, count: int) -> list[bool]:
        data = self.take((count + 7) // 8)
        return [bool(data[index // 8] << index % 8 & 0x80) for index in range(count)]

    def checksums(self, count: int) -> list[bool]:
        """Skips the checksums. Gives which ones there were."""
        known = [True] * count if self.byte() else self.flags(count)
        self.take(4 * sum(known))
        return known

    def expect(self, kind: int) -> None:
        if self.byte() != kind:
            raise ValueError("7z header")

    def entries(self) -> list[Entry]:
        folders: list[tuple[_Folder, list[int]]] = []
        while (kind := self.byte()) != END:
            if kind == STREAMS:
                folders = self.streams()
            elif kind == FILES:
                return self._files(folders)
            else:
                raise UnsupportedFile
        return []

    def streams(self) -> list[tuple[_Folder, list[int]]]:
        """Each folder, with the sizes of the files in it."""
        start = 0
        packed: list[int] = []
        folders: list[_Folder] = []
        files: list[list[int]] | None = None
        while (kind := self.byte()) != END:
            if kind == PACKED:
                start = HEADER_SIZE + self.number()
                count = self.number()
                while (kind := self.byte()) != END:
                    if kind == SIZES:
                        packed = self.numbers(count)
                    elif kind == CHECKSUMS:
                        self.checksums(count)
            elif kind == FOLDERS:
                folders = self._folders()
            elif kind == SUBSTREAMS:
                files = self._substreams(folders)
            else:
                raise ValueError("7z header")
        if len(packed) != len(folders):
            raise UnsupportedFile
        for folder, size in zip(folders, packed, strict=True):
            folder.start, folder.packed_size = start, size
            start += size
        return list(zip(folders, files or [[folder.size] for folder in folders], strict=True))

    def _folders(self) -> list[_Folder]:
        self.expect(FOLDER)
        count = self.number()
        self.expect(0)
        folders = [self._folder() for _ in range(count)]
        self.expect(FOLDER_SIZES)
        for folder in folders:
            folder.size = self.number()
        while (kind := self.byte()) != END:
            if kind == CHECKSUMS:
                for folder, known in zip(folders, self.checksums(count), strict=True):
                    folder.has_checksum = known
        return folders

    def _folder(self) -> _Folder:
        if self.number() != 1:  # several methods one after another
            raise UnsupportedFile
        kind = self.byte()
        method = self.take(kind & 0x0F)
        if kind & 0x10:
            raise UnsupportedFile
        return _Folder(method, self.take(self.number()) if kind & 0x20 else b"")

    def _substreams(self, folders: list[_Folder]) -> list[list[int]]:
        counts = [1] * len(folders)
        kind = self.byte()
        if kind == FILE_COUNTS:
            counts = self.numbers(len(folders))
            kind = self.byte()
        # The size of the last file in a folder is not written, because it is what remains.
        sizes = []
        for folder, count in zip(folders, counts, strict=True):
            known = self.numbers(count - 1) if kind == SIZES and count else []
            sizes.append([*known, folder.size - sum(known)] if count else [])
        if kind == SIZES:
            kind = self.byte()
        while kind != END:
            if kind != CHECKSUMS:
                raise ValueError("7z header")
            self.checksums(
                sum(
                    count
                    for folder, count in zip(folders, counts, strict=True)
                    if count != 1 or not folder.has_checksum  # that one was written with the folder
                )
            )
            kind = self.byte()
        return sizes

    def _files(self, folders: list[tuple[_Folder, list[int]]]) -> list[Entry]:
        count = self.number()
        names: list[str] = []
        empty: list[bool] = []
        while (kind := self.byte()) != END:
            data = _Header(self.take(self.number()))
            if kind == NAMES:
                data.expect(0)
                names = data.take(len(data._data) - 1).decode("utf-16-le", "replace").split("\0")
            elif kind == EMPTY_STREAMS:
                empty = data.flags(count)
        named = (name for index, name in enumerate(names[:count]) if not (empty and empty[index]))
        entries = []
        for folder, sizes in folders:
            offset = 0
            for size in sizes:
                entries.append(Entry(next(named, ""), size, folder, offset))
                offset += size
        return entries
