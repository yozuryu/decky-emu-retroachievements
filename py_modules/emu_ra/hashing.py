"""RetroAchievements' identification hashes for cartridge and arcade games.

These follow the rules in RetroAchievements' rcheevos library (MIT), src/hash/rc_hash_rom.c.
"""

from collections.abc import Callable
from hashlib import md5
from typing import IO

from .unpack import MAX_SIZE

DS_HEADER_SIZE = 0x160
DS_ICON_SIZE = 0xA00
DS_MAX_CODE_SIZE = 16 * 1024 * 1024


class NotAGame(Exception):
    """The file is not a game for the system it was hashed as."""


HashRule = Callable[[IO[bytes]], str]


def _md5(data: bytes | bytearray | memoryview) -> str:
    return md5(data, usedforsecurity=False).hexdigest()


def _without_header(size: int, is_present: Callable[[bytes], bool]) -> HashRule:
    def rule(file: IO[bytes]) -> str:
        data = file.read(MAX_SIZE)
        return _md5(memoryview(data)[size:] if is_present(data) else data)

    return rule


def whole_file(file: IO[bytes]) -> str:
    return _md5(file.read(MAX_SIZE))


nes = _without_header(16, lambda data: len(data) > 16 and data.startswith((b"NES\x1a", b"FDS\x1a")))
snes = _without_header(512, lambda data: len(data) % 0x2000 == 512)
pc_engine = _without_header(512, lambda data: len(data) & 512 != 0)
atari_7800 = _without_header(128, lambda data: len(data) > 128 and data[1:10] == b"ATARI7800")
lynx = _without_header(64, lambda data: len(data) > 64 and data.startswith(b"LYNX\0"))


def nintendo_64(file: IO[bytes]) -> str:
    """Hashes the console's own byte order, whichever order the file was dumped in."""
    data = bytearray(file.read(MAX_SIZE))
    first = data[0] if data else None
    if first in (0x80, 0xE8, 0x22):
        return _md5(data)
    if first not in (0x37, 0x40):
        raise NotAGame

    word = 2 if first == 0x37 else 4
    if len(data) % word:  # cut short
        raise NotAGame
    swapped = bytearray(len(data))
    for offset in range(word):
        swapped[offset::word] = data[word - 1 - offset :: word]
    return _md5(swapped)


def nintendo_ds(file: IO[bytes]) -> str:
    """Hashes the header, both programs and the icon, because the rest can be very large."""
    start = 0
    header = file.read(512)
    if header[:4] == b"\x2e\x00\x00\xea" and header[0xB0:0xB4] == b"\x44\x46\x96\x00":  # SuperCard header
        start = 512
        header = file.read(512)
    if len(header) < 512:
        raise NotAGame

    def field(offset: int) -> int:
        return int.from_bytes(header[offset : offset + 4], "little")

    arm9_start, arm9_size = field(0x20), field(0x2C)
    arm7_start, arm7_size = field(0x30), field(0x3C)
    if arm9_size + arm7_size > DS_MAX_CODE_SIZE:
        raise NotAGame

    result = md5(header[:DS_HEADER_SIZE], usedforsecurity=False)
    for offset, size in ((arm9_start, arm9_size), (arm7_start, arm7_size)):
        file.seek(start + offset)
        code = file.read(size)
        if len(code) < size:
            raise NotAGame
        result.update(code)
    file.seek(start + field(0x68))
    result.update(file.read(DS_ICON_SIZE).ljust(DS_ICON_SIZE, b"\0"))
    return result.hexdigest()


def arduboy(file: IO[bytes]) -> str:
    """Hashes a text file with every line ending turned into a newline, and one added at the end."""
    lines = file.read(MAX_SIZE).replace(b"\r\n", b"\n").replace(b"\r", b"\n")
    return _md5(lines if lines.endswith(b"\n") else lines + b"\n")


def neo_geo(file: IO[bytes]) -> str:
    """Hashes a .neo file without its header, whose text depends on the tool that made it."""
    if not file.read(4096).startswith(b"NEO\x01"):
        raise NotAGame
    data = file.read(MAX_SIZE)
    if not data:
        raise NotAGame
    return _md5(data)


def arcade(name: str) -> str:
    """RA identifies an arcade game by the name of its file, because emulators only accept the right contents."""
    return _md5(name.encode())
