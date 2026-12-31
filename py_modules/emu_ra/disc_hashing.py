"""RetroAchievements' identification hashes for disc games.

A disc is too large to hash whole, so each system has its own rule for the few parts that tell its games apart.
These follow the rules in RetroAchievements' rcheevos library (MIT), src/hash/rc_hash_disc.c.
"""

import re
from collections.abc import Callable, Iterable
from hashlib import md5
from typing import IO

from .discs import SECTOR, Disc, FileSystem, OpenTrack
from .hashing import NotAGame
from .unpack import MAX_SIZE

DiscRule = Callable[[Disc], str]

RAW_SECTOR = 2352
DREAMCAST_GAME_TRACK = 3
PC_ENGINE_CD = b"PC Engine CD-ROM SYSTEM"
OPERA = b"\x01ZZZZZ\x01"  # the file system of the 3DO
GAMECUBE = b"\xc2\x33\x9f\x3d"
WII = b"\x5d\x1c\x9e\xa3"
WII_CLUSTER = 0x7C00  # what is left of 32 KB after its checksums
JAGUAR = b"ATARI APPROVED DATA HEADER ATRI "
JAGUAR_HOMEBREW_HASH = "254487b59ab21bc005338e85cbf9fd2f"  # a loader that many homebrew games share


def _md5(parts: Iterable[bytes]) -> str:
    result = md5(usedforsecurity=False)
    for part in parts:
        result.update(part)
    return result.hexdigest()


def _require(condition: object) -> None:
    if not condition:
        raise NotAGame


def _little(data: bytes) -> int:
    return int.from_bytes(data, "little")


def _big(data: bytes) -> int:
    return int.from_bytes(data, "big")


def _files(disc: Disc, *paths: bytes) -> str:
    """Hashes the contents of these files, one after another."""
    files = FileSystem(disc.open(disc.track(1)))
    parts: list[bytes] = []
    for path in paths:
        file = files.find(path)
        if file is None:
            raise NotAGame
        parts += files.read(file, min(file.size, MAX_SIZE))
    return _md5(parts)


def _sectors(track: OpenTrack, first: int, count: int) -> Iterable[bytes]:
    for sector in range(first, first + count):
        data = track.read(sector)
        _require(len(data) == SECTOR)
        yield data


def psp(disc: Disc) -> str:
    return _files(disc, rb"PSP_GAME\PARAM.SFO", rb"PSP_GAME\SYSDIR\EBOOT.BIN")


def _boot_program(files: FileSystem, line: bytes) -> bytes | None:
    """The program that SYSTEM.CNF tells the console to start."""
    settings = files.find(b"SYSTEM.CNF")
    if settings is None:
        return None
    text = b"".join(files.read(settings, SECTOR - 1)).partition(b"\0")[0]
    match = re.search(rb"^" + line + rb"\\*([^\s;]*)", text, re.MULTILINE)
    return match[1][:63] if match else None


def playstation(disc: Disc) -> str:
    files = FileSystem(disc.open(disc.track(1)))
    name = _boot_program(files, rb"BOOT\s*=\s*(?:cdrom:)?")
    program = files.find(name) if name else None
    if program is None:
        name = b"PSX.EXE"
        program = files.find(name)
    if name is None or program is None:
        raise NotAGame
    size = program.size
    head = b"".join(files.read(program, 32))
    _require(len(head) == 32)
    if head.startswith(b"PS-X EX"):
        size = _little(head[28:32]) + SECTOR  # the program says its size itself, without this header
    return _md5([name, *files.read(program, min(size, MAX_SIZE))])


def playstation_2(disc: Disc) -> str:
    files = FileSystem(disc.open(disc.track(1)))
    name = _boot_program(files, rb"BOOT2\s*=\s*(?:cdrom0:)?")
    program = files.find(name) if name else None
    if name is None or program is None:
        raise NotAGame
    return _md5([name, *files.read(program, min(program.size, MAX_SIZE))])


def _sega_header(marker: bytes) -> DiscRule:
    def rule(disc: Disc) -> str:
        header = disc.open(disc.track(1)).read(0, 512)
        _require(len(header) == 512 and header.startswith(marker))
        return _md5([header])

    return rule


sega_cd = _sega_header(b"SEGADISCSYSTEM  ")
saturn = _sega_header(b"SEGA SEGASATURN ")


def dreamcast(disc: Disc) -> str:
    # Games on CD instead of GD-ROM have a single data track.
    for choice in (disc.track(DREAMCAST_GAME_TRACK), disc.first_data_track()):
        if choice is None:
            continue
        track = disc.open(choice)
        header = track.read(track.start, 256)
        if header.startswith(b"SEGA SEGAKATANA "):
            break
    else:
        raise NotAGame
    name = re.match(rb"[^\s]*", header[96:112])
    program = FileSystem(track).find(name[0]) if name and name[0] else None
    if program is None:
        raise NotAGame
    if not track.read(program.sector, 1):  # the program is usually in the last track
        track = disc.open(disc.tracks[-1])
    data = [*FileSystem(track).read(program, min(program.size, MAX_SIZE))]
    _require(data and len(data[0]) == min(program.size, SECTOR))
    return _md5([header, *data])


def pc_engine_cd(disc: Disc) -> str:
    return _pc_engine_track(disc.open(disc.first_data_track()))


def _pc_engine_track(track: OpenTrack) -> str:
    header = track.read(track.start + 1, 128)
    _require(len(header) == 128)
    if header[32:].startswith(PC_ENGINE_CD):
        return _md5([header[106:], *_sectors(track, track.start + _big(header[:3]), header[3])])
    files = FileSystem(track)  # as on Games Express discs
    program = files.find(b"BOOT.BIN")
    if program is None or program.size >= MAX_SIZE:
        raise NotAGame
    return _md5(files.read(program, program.size))


def pc_fx(disc: Disc) -> str:
    for choice in (disc.largest_data_track(), disc.track(2)):
        if choice is None:
            continue
        track = disc.open(choice)
        if track.read(track.start, 32).startswith(b"PC-FX:Hu_CD-ROM"):
            header = track.read(track.start + 1, 128)
            _require(len(header) == 128)
            first, count = _little(header[32:35]), _little(header[36:39])
            _require(count * SECTOR <= MAX_SIZE)
            return _md5([header, *_sectors(track, track.start + first, count)])
    track = disc.open(disc.track(2))
    _require(PC_ENGINE_CD in track.read(track.start + 1, 128))  # some games have the older console's header
    return _pc_engine_track(track)


def neo_geo_cd(disc: Disc) -> str:
    """Hashes the programs named in the list of files to load."""
    files = FileSystem(disc.open(disc.track(1)))
    listing = files.find(b"IPL.TXT")
    if listing is None:
        raise NotAGame
    text = b"".join(files.read(listing, 1023)).partition(b"\0")[0].partition(b"\x1a")[0]
    names = re.findall(rb"^([^.\n]*\.PRG)", text, re.MULTILINE | re.IGNORECASE)
    _require(names)
    return _files(disc, *names)


def three_do(disc: Disc) -> str:
    track = disc.open(disc.track(1))
    header = track.read(0, 132)
    _require(len(header) == 132 and header.startswith(OPERA))
    block_size = _big(header[0x4D:0x50])
    folder = _big(header[0x65:0x68]) * block_size
    sector = folder // SECTOR
    seen: set[int] = set()
    while sector not in seen:  # a folder can be continued in another sector
        seen.add(sector)
        entries = track.read(sector)
        _require(len(entries) == SECTOR)
        place, end = _big(entries[0x12:0x14]), _big(entries[0x0D:0x10])
        while end < SECTOR and place < min(end, SECTOR - 0x48):
            entry = entries[place : place + 0x48]
            if entry[3] == 2 and entry[0x20:0x40].partition(b"\0")[0].lower() == b"launchme":
                first = _big(entry[0x45:0x48]) * _big(entry[0x0D:0x10]) // SECTOR
                size = _big(entry[0x11:0x14])
                _require(size)
                data = b"".join(_sectors(track, first, -(-size // SECTOR)))
                return _md5([header, data[:size]])
            place += 0x48 + entry[0x43] * 4
        following = _big(entries[2:4])
        if following == 0xFFFF:
            break
        sector = (folder + following * block_size) // SECTOR
    raise NotAGame


def jaguar_cd(disc: Disc) -> str:
    """Hashes the program that starts the second session. A Jaguar disc is stored as if it was music."""
    track = disc.open(next((track for track in disc.tracks if track.session == 2), None))
    data = track.read(track.start, RAW_SECTOR)
    swapped = data.find(_swap(JAGUAR), 64)
    place = swapped if swapped >= 0 else data.find(JAGUAR, 64)
    _require(place >= 0)
    hash = _jaguar_program(track, track.start, place + 36, swapped >= 0)
    if hash != JAGUAR_HOMEBREW_HASH or swapped < 0:
        return hash
    track = disc.open(disc.track(2))
    _require(track.read(track.start, RAW_SECTOR)[0x5E:].startswith(b"RT!IRTKA"))
    return _jaguar_program(track, track.start, 0xA6, True)


def _jaguar_program(track: OpenTrack, sector: int, place: int, is_swapped: bool) -> str:
    """Hashes a program that comes right after its own size."""

    def read(sector: int) -> bytes:
        data = track.read(sector, RAW_SECTOR)
        _require(len(data) == RAW_SECTOR)
        return _swap(data) if is_swapped else data

    data = read(sector)
    size = min(_big(data[place : place + 4]), MAX_SIZE)
    _require(size)
    parts = [data[place + 4 : place + 4 + size]]
    left = size - len(parts[0])
    while left:
        sector += 1
        parts.append(read(sector)[:left])
        left -= len(parts[-1])
    return _md5(parts)


def _swap(data: bytes) -> bytes:
    result = bytearray(data)
    result[::2], result[1::2] = data[1::2], data[::2]
    return bytes(result)


Reader = Callable[[int, int], bytes]


def _whole_image(disc: Disc) -> Reader:
    if disc.image is None:
        raise NotAGame
    file: IO[bytes] = disc.image

    def read(offset: int, size: int) -> bytes:
        file.seek(offset)
        data = file.read(size)
        _require(len(data) == size)
        return data

    return read


def gamecube(disc: Disc) -> str:
    read = _whole_image(disc)
    _require(read(0x1C, 4) == GAMECUBE)
    return _md5(_nintendo_program(read, 0, 0))


def _nintendo_program(read: Reader, start: int, shift: int) -> Iterable[bytes]:
    """The header, the program that loads the game, and the parts of the game's own program."""
    loader = read(start + 0x2440 + 0x14, 8)
    header = read(start, min(0x2440 + 0x20 + _big(loader[:4]) + _big(loader[4:]), 1 << 20))
    yield header
    table = read(start + (_big(header[0x420:0x424]) << shift), 0xD8)
    for index in range(0, 18 * 4, 4):
        size = _big(table[0x90 + index : 0x94 + index]) << shift
        _require(size <= MAX_SIZE)
        if size:
            # These places count from the start of the program, but rcheevos leaves that start out.
            yield read(start + (_big(table[index : index + 4]) << shift), size)


def wii(disc: Disc) -> str:
    read = _whole_image(disc)
    if read(0x18, 4) == WII:
        return _md5(_wii_disc(read))
    _require(read(4, 4) == b"Is\0\0")
    return _md5(_wii_package(read))


def _wii_disc(read: Reader) -> Iterable[bytes]:
    yield read(0, 0x80)
    yield read(0x4E000, 4)  # the region
    groups = read(0x40000, 32)
    counts = [_big(groups[place : place + 4]) for place in range(0, 32, 8)]
    _require(0 < sum(counts) <= 16)
    for place, count in zip(range(4, 32, 8), counts, strict=True):
        table = read(_big(groups[place : place + 4]) << 2, count * 8)
        for entry in range(0, len(table), 8):
            if _big(table[entry + 4 : entry + 8]) != 1:  # not the one with a system update
                yield from _wii_partition(read, _big(table[entry : entry + 4]) << 2)


def _wii_partition(read: Reader, partition: int) -> Iterable[bytes]:
    info = read(partition + 0x2A4, 0x1C)
    yield read(partition + (_big(info[4:8]) << 2), min(_big(info[:4]), WII_CLUSTER))
    # This place counts from the start of the partition, but rcheevos reads it from the start of the disc.
    start, size = _big(info[0x14:0x18]) << 2, _big(info[0x18:0x1C]) << 2
    if read(0x61, 1) == b"\0":  # encrypted, like every disc that was sold
        for cluster in range(min(size // 0x8000, 1024)):
            yield read(start + cluster * 0x8000 + 0x400, WII_CLUSTER)
    else:
        yield from _nintendo_program(read, start, 2)


def _wii_package(read: Reader) -> Iterable[bytes]:
    """The description and contents of a game from the Wii Shop, a .wad."""
    header = read(0, 0x20)
    certificates, ticket, size = (_align(_big(header[place : place + 4]), 0x40) for place in (0x08, 0x10, 0x14))
    start = 0x40 + certificates + ticket
    description = read(start, min(size, MAX_SIZE))
    yield description
    place = start + len(description)
    for index in range(_big(read(start + 0x1DE, 2))):
        size = _align(_big(read(start + 0x1E4 + 8 + index * 0x24, 8)), 16)
        yield read(place, min(size, MAX_SIZE))
        place = _align(place + size, 0x40)


def _align(value: int, step: int) -> int:
    return -(-value // step) * step
