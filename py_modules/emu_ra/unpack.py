"""What the readers of compressed files share."""

import io
import lzma
import zipfile
import zlib
from collections.abc import Callable, Iterator
from functools import lru_cache
from typing import IO, Any

MAX_SIZE = 64 * 1024 * 1024  # RA never hashes more than this of one file

try:
    from compression import zstd  # new in Python 3.14
except ImportError:
    HAS_ZSTD = False
else:
    HAS_ZSTD = True


class UnsupportedFile(Exception):
    """The file is of a kind this plugin cannot identify."""


# What reading a damaged file can raise. RuntimeError is for zips with a password or a rare kind of compression.
DAMAGED: tuple[type[Exception], ...] = (
    zipfile.BadZipFile,
    zlib.error,
    lzma.LZMAError,
    EOFError,
    IndexError,
    MemoryError,
    OverflowError,
    RuntimeError,
    ValueError,
)
if HAS_ZSTD:
    DAMAGED += (zstd.ZstdError,)


def inflate(data: bytes, size: int) -> bytes:
    return zlib.decompressobj(-zlib.MAX_WBITS).decompress(data, size)


def unzstd(data: bytes, size: int) -> bytes:
    if not HAS_ZSTD:
        raise UnsupportedFile
    return zstd.ZstdDecompressor().decompress(data, size)


def lzma_decoder(filter: dict[str, int]) -> lzma.LZMADecompressor:
    return lzma.LZMADecompressor(lzma.FORMAT_RAW, filters=[filter])


def lzma_filter(properties: bytes) -> dict[str, int]:
    """Reads the settings of LZMA or LZMA2 as 7-Zip writes them."""
    if len(properties) == 1:
        exponent = properties[0]
        if exponent >= 40:
            raise ValueError("dictionary too large")
        return {"id": lzma.FILTER_LZMA2, "dict_size": (2 | exponent & 1) << (exponent // 2 + 11)}
    rest, lc = divmod(properties[0], 9)
    pb, lp = divmod(rest, 5)
    size = int.from_bytes(properties[1:5], "little")
    return {"id": lzma.FILTER_LZMA1, "dict_size": max(size, 4096), "lc": lc, "lp": lp, "pb": pb}


class _BlockFile(io.RawIOBase):
    def __init__(self, size: int, block_size: int, load: Callable[[int], bytes]) -> None:
        self._size = size
        self._block_size = block_size
        self._load = lru_cache(maxsize=4)(load)
        self._position = 0

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self._position

    def seek(self, offset: int, whence: int = io.SEEK_SET) -> int:
        start = {io.SEEK_SET: 0, io.SEEK_CUR: self._position, io.SEEK_END: self._size}[whence]
        self._position = max(0, start + offset)
        return self._position

    def readinto(self, buffer: Any) -> int:
        number, start = divmod(self._position, self._block_size)
        end = min(start + len(buffer), self._block_size, start + self._size - self._position)
        if end <= start:
            return 0
        data = self._load(number)[start:end]
        if len(data) < end - start:
            raise EOFError
        buffer[: len(data)] = data
        self._position += len(data)
        return len(data)


def block_file(size: int, block_size: int, load: Callable[[int], bytes]) -> IO[bytes]:
    """A file made of blocks of one size, each loaded when it is first needed."""
    if not 0 < block_size <= MAX_SIZE:
        raise ValueError("block size")
    return io.BufferedReader(_BlockFile(size, block_size, load))


class _StreamFile(io.RawIOBase):
    def __init__(self, start: Callable[[], Iterator[bytes]]) -> None:
        self._start = start
        self._rewind()

    def _rewind(self) -> None:
        self._chunks = self._start()
        self._chunk = memoryview(b"")
        self._position = 0

    def readable(self) -> bool:
        return True

    def seekable(self) -> bool:
        return True

    def tell(self) -> int:
        return self._position

    def seek(self, offset: int, whence: int = io.SEEK_SET) -> int:
        target = max(0, offset + (self._position if whence == io.SEEK_CUR else 0))
        if whence == io.SEEK_END:
            raise io.UnsupportedOperation("seek from the end")
        if target < self._position:
            self._rewind()
        while self._position < target and self._take(target - self._position):
            pass
        return self._position

    def readinto(self, buffer: Any) -> int:
        data = self._take(len(buffer))
        buffer[: len(data)] = data
        return len(data)

    def _take(self, size: int) -> memoryview:
        while not self._chunk:
            chunk = next(self._chunks, None)
            if chunk is None:
                return self._chunk
            self._chunk = memoryview(chunk)
        taken, self._chunk = self._chunk[:size], self._chunk[size:]
        self._position += len(taken)
        return taken


def stream_file(start: Callable[[], Iterator[bytes]]) -> IO[bytes]:
    """A file that can only be decompressed from the start. Going back in it starts again."""
    return io.BufferedReader(_StreamFile(start), 1 << 16)
