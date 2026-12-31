"""Makes small discs that follow each system's rules, without a byte of any real game."""

import struct
import zlib
from collections.abc import Callable
from pathlib import Path
from random import Random

SECTOR = 2048
PC_ENGINE_CD = b"PC Engine CD-ROM SYSTEM"
Files = dict[str, bytes]


def filling(size: int, seed: int = 1) -> bytes:
    return Random(seed).randbytes(size)


def padded(data: bytes, size: int = SECTOR) -> bytes:
    return data + bytes(-len(data) % size)


def iso(files: Files, start: bytes = b"", first: int = 0, elsewhere: dict[str, int] | None = None) -> bytes:
    """An image with an ISO 9660 file system.

    `start` is what the disc has before it, and `first` the number of the image's first sector. `elsewhere` gives the
    sector of files that are not in this image.
    """
    folders: dict[str, dict[str, bytes | None]] = {"": {}}
    for path, data in files.items():
        parts = path.split("/")
        for depth, name in enumerate(parts):
            parent = "/".join(parts[:depth])
            is_file = depth == len(parts) - 1
            folders.setdefault(parent, {})[f"{name};1" if is_file else name] = data if is_file else None

    # Each folder gets two sectors, and the files follow.
    places = {path: 20 + 2 * index for index, path in enumerate(folders)}
    end = 20 + 2 * len(folders)
    contents = b""
    records: dict[str, bytes] = {}
    for path, entries in folders.items():
        listing = _record(b"\0", first + places[path], 2 * SECTOR, True) * 2
        for name, data in sorted(entries.items()):
            full = f"{path}/{name}".lstrip("/")
            if data is None:
                record = _record(name.encode(), first + places[full], 2 * SECTOR, True)
            else:
                sector = (elsewhere or {}).get(full.removesuffix(";1"), first + end + len(contents) // SECTOR)
                record = _record(name.encode(), sector, len(data), False)
                if sector == first + end + len(contents) // SECTOR:
                    contents += padded(data)
            if len(listing) % SECTOR + len(record) > SECTOR - 40:
                listing = padded(listing)
            listing += record
        records[path] = listing.ljust(2 * SECTOR, b"\0")

    volume = bytearray(b"\x01CD001\x01".ljust(SECTOR, b"\0"))
    volume[128:132] = struct.pack("<HH", SECTOR, SECTOR)
    volume[156:190] = _record(b"\0", first + 20, 2 * SECTOR, True)
    return start.ljust(16 * SECTOR, b"\0") + bytes(volume) + bytes(3 * SECTOR) + b"".join(records.values()) + contents


def _record(name: bytes, sector: int, size: int, is_folder: bool) -> bytes:
    length = 33 + len(name) + (len(name) + 1) % 2
    record = bytearray(length)
    record[0] = length
    record[2:6], record[10:14] = struct.pack("<I", sector), struct.pack("<I", size)
    record[25] = 2 if is_folder else 0
    record[32] = len(name)
    record[33 : 33 + len(name)] = name
    return bytes(record)


def raw(image: bytes, mode: int = 1, first: int = 0) -> bytes:
    """The same image with everything a CD has around the data of each sector, except correct error codes."""
    result = b""
    for number, start in enumerate(range(0, len(image), SECTOR), first + 150):
        minutes, seconds, frames = number // 4500, number // 75 % 60, number % 75
        time = bytes((value // 10 << 4) + value % 10 for value in (minutes, seconds, frames))
        head = b"\0" + b"\xff" * 10 + b"\0" + time + bytes([mode]) + bytes(8 if mode == 2 else 0)
        result += (head + image[start : start + SECTOR]).ljust(2352, b"\0")
    return result


def cue(path: Path, *files: tuple[str, list[str]]) -> Path:
    lines = []
    for name, tracks in files:
        lines += [f'FILE "{name}" BINARY', *tracks]
    path.write_text("\n".join(lines))
    return path


def music(sectors: int) -> bytes:
    return b"".join(struct.pack("<hh", n * 37 % 3000, -n * 11 % 900) for n in range(sectors * 588))


def playstation(boot: str = r"cdrom:\SLUS_000.01;1", size: int = 5000) -> bytes:
    program = b"PS-X EXE".ljust(28, b"\0") + struct.pack("<I", size - SECTOR) + filling(size - 32)
    config = f"BOOT = {boot}\r\nTCB = 4\r\n".encode()
    return iso({"SYSTEM.CNF": config, "SLUS_000.01": program, "DATA/MOVIE.STR": filling(9000, 2)})


def playstation_2() -> bytes:
    config = b"BOOT2 = cdrom0:\\SLUS_200.01;1\r\nVER = 1.00\r\n"
    return iso({"SYSTEM.CNF": config, "SLUS_200.01": b"\x7fELF" + filling(70000), "Z.BIN": filling(9000, 2)})


def psp() -> bytes:
    files = {"PSP_GAME/PARAM.SFO": b"\0PSF" + filling(900), "PSP_GAME/SYSDIR/EBOOT.BIN": b"~PSP" + filling(50000)}
    return iso({"UMD_DATA.BIN": b"HOME-00001", **files})


def psp_for_chd() -> bytes:
    """A program with something in it for each way chdman can store a piece of a disc."""
    random = Random(3)
    code = b"".join(random.choice((b"lw a0,", b"sw t1,", b"jal ")) + random.randbytes(1) for _ in range(3000))
    numbers = bytes(min(255, int(random.expovariate(0.03))) for _ in range(12000))
    program = b"~PSP" + b"".join(padded(part, 8192) for part in (code, numbers, music(4), filling(8192), code))
    return iso({"PSP_GAME/PARAM.SFO": b"\0PSF" + filling(300), "PSP_GAME/SYSDIR/EBOOT.BIN": program})


def dreamcast(first: int = 0, elsewhere: dict[str, int] | None = None) -> bytes:
    header = bytearray(b"SEGA SEGAKATANA SEGA ENTERPRISES".ljust(256, b" "))
    header[96:112] = b"1ST_READ.BIN    "
    return iso({"1ST_READ.BIN": filling(6000), "A.BIN": filling(5000, 2)}, bytes(header), first, elsewhere)


def sega(marker: bytes) -> bytes:
    return iso({"GAME.BIN": filling(5000)}, marker + filling(600))


def pc_engine_cd() -> bytes:
    boot = bytes((0, 0, 4, 3)).ljust(32, b"\0") + PC_ENGINE_CD.ljust(74, b"\0") + b"HOMEBREW GAME".ljust(22)
    return bytes(SECTOR) + padded(boot) + bytes(2 * SECTOR) + filling(20 * SECTOR)


def games_express(first: int = 0) -> bytes:
    return iso({"BOOT.BIN": filling(5000)}, filling(9000, 2), first)


def pc_fx() -> bytes:
    boot = b"HOMEBREW GAME".ljust(32) + struct.pack("<II", 5, 4)
    return padded(b"PC-FX:Hu_CD-ROM ") + padded(boot + filling(100)) + filling(40 * SECTOR)


def neo_geo_cd() -> bytes:
    listing = b"FIX.FIX,0,0\r\nA.PRG,0,0\r\nB.PRG,0,8000\r\n\x1a"
    return iso({"IPL.TXT": listing, "A.PRG": filling(5000), "B.PRG": filling(3000, 2), "FIX.FIX": filling(99)})


def three_do() -> bytes:
    header = bytearray(132)
    header[:7] = b"\x01ZZZZZ\x01"
    header[0x4C:0x50], header[0x64:0x68] = struct.pack(">I", SECTOR), struct.pack(">I", 3)
    entries = b""
    for name, block, size in ((b"Data", 9, 100), (b"LaunchMe", 5, 5000)):
        entry = bytearray(0x48)
        entry[0:4], entry[0x0C:0x14] = struct.pack(">I", 2), struct.pack(">II", SECTOR, size)
        entry[0x20 : 0x20 + len(name)] = name
        entry[0x44:0x48] = struct.pack(">I", block)
        entries += entry
    folder = struct.pack(">iiIII", -1, -1, 0, 20 + len(entries), 20) + entries
    return padded(bytes(header)) + bytes(2 * SECTOR) + padded(folder) + bytes(SECTOR) + filling(20 * SECTOR)


def jaguar_cd(size: int = 9000) -> bytes:
    """The track that starts the second session, in the byte order it is stored in."""
    data = b"\0\0" + b"ATRI" * 16 + b"ATARI APPROVED DATA HEADER ATRI " + struct.pack(">II", 0x4000, size)
    data = padded(data + filling(size), 2352)
    return b"".join(bytes((second, first)) for first, second in zip(data[::2], data[1::2], strict=True))


def gamecube() -> bytes:
    disc = bytearray(filling(8 * 32768))
    disc[:0x20] = b"GHBE01".ljust(0x1C, b"\0") + b"\xc2\x33\x9f\x3d"
    disc[0x420:0x424] = struct.pack(">I", 0x8000)
    disc[0x2454:0x245C] = struct.pack(">II", 0x1800, 0x300)
    table = [0] * 54
    for index, (offset, size) in {0: (0x100, 0x5000), 7: (0x5100, 0x2000), 8: (0x9000, 0x20)}.items():
        table[index], table[36 + index] = offset, size
    disc[0x8000:0x80D8] = struct.pack(">54I", *table)
    return bytes(disc)


def wii(encrypted: bool = True) -> bytes:
    disc = bytearray(filling(0x70000))
    disc[:0x20] = b"RHBE01".ljust(0x18, b"\0") + b"\x5d\x1c\x9e\xa3" + bytes(4)
    disc[0x61] = not encrypted
    disc[0x40000:0x40020] = struct.pack(">8I", 2, 0x40020 >> 2, 1, 0x40040 >> 2, 0, 0, 0, 0)
    disc[0x40020:0x40030] = struct.pack(">4I", 0x50000 >> 2, 1, 0x58000 >> 2, 0)  # an update, then the game
    disc[0x40040:0x40048] = struct.pack(">2I", 0x60000 >> 2, 2)
    for place, size in ((0x50000, 0x208), (0x58000, 0x300), (0x60000, 0x9000)):
        disc[place + 0x2A4 : place + 0x2AC] = struct.pack(">2I", size, 0x2C0 >> 2)
        disc[place + 0x2B8 : place + 0x2C0] = struct.pack(">2I", 0x20000 >> 2, 0x28000 >> 2)
    if not encrypted:
        disc[0x20420:0x20424] = struct.pack(">I", 0x8000 >> 2)
        disc[0x22454:0x2245C] = struct.pack(">II", 0x1800, 0x300)
        table = [0] * 54
        for index, (offset, size) in {0: (0x100, 0x5000), 7: (0x5100, 0x2000), 8: (0x9000, 0x20)}.items():
            table[index], table[36 + index] = offset >> 2, size >> 2
        disc[0x28000:0x280D8] = struct.pack(">54I", *table)
    return bytes(disc)


def wad() -> bytes:
    contents = [filling(size, seed) for seed, size in enumerate((0x1234, 0x40, 0x777))]
    description = bytearray(filling(0x1E4 + 0x24 * len(contents)))
    description[0x1DE:0x1E0] = struct.pack(">H", len(contents))
    for index, content in enumerate(contents):
        description[0x1EC + index * 0x24 : 0x1F4 + index * 0x24] = struct.pack(">Q", len(content))
    header = struct.pack(">I4s6I", 0x20, b"Is\0\0", 0xA01, 0, 0x2A4, len(description), 0x2000, 0)
    parts = [header, filling(0xA01), filling(0x2A4), description, *contents]
    return b"".join(part.ljust(-(-len(part) // 0x40) * 0x40, b"\0") for part in parts)


def wbfs(image: bytes) -> bytes:
    shift = 18
    blocks = [image[start : start + (1 << shift)] for start in range(0, len(image), 1 << shift)]
    table = b"".join(struct.pack(">H", number + 1) for number in range(len(blocks)))
    header = (b"WBFS" + struct.pack(">I2B", 0, 9, shift) + b"\0\0\1").ljust(0x200, b"\0") + image[:0x100] + table
    return header.ljust(1 << shift, b"\0") + b"".join(blocks)


def cso(image: bytes, block: int = SECTOR) -> bytes:
    """Made by hand like the other compressed images below, following their descriptions."""
    blocks = [image[start : start + block] for start in range(0, len(image), block)]
    place = 0x18 + 4 * (len(blocks) + 1)
    index, data = b"", b""
    for part in blocks:
        packed = zlib.compress(part, 9, -15)
        is_plain = len(packed) >= len(part)
        index += struct.pack("<I", place + len(data) | is_plain << 31)
        data += part if is_plain else packed
    index += struct.pack("<I", place + len(data))
    return b"CISO" + struct.pack("<IQIBBH", 0x18, len(image), block, 1, 0, 0) + index + data


def ciso(image: bytes, block: int = 0x8000) -> bytes:
    blocks = [image[start : start + block] for start in range(0, len(image), block)]
    used = bytes(any(part) for part in blocks)
    return (b"CISO" + struct.pack("<I", block) + used).ljust(0x8000, b"\0") + b"".join(filter(any, blocks))


def gcz(image: bytes, block: int = 0x4000) -> bytes:
    offsets, data = b"", b""
    parts = [image[start : start + block].ljust(block, b"\0") for start in range(0, len(image), block)]
    for part in parts:
        packed = zlib.compress(part)
        is_plain = len(packed) >= len(part)
        offsets += struct.pack("<Q", len(data) | is_plain << 63)
        data += part if is_plain else packed
    head = struct.pack("<IIQQII", 0xB10BC001, 0, len(data), len(image), block, len(parts))
    return head + offsets + bytes(4 * len(parts)) + data


def rvz(image: bytes, seeds: dict[int, bytes], method: int, pack: Callable[[bytes], bytes], settings: bytes) -> bytes:
    """`seeds` are for the chunks of 32 KiB that end with 16 KiB of random filling."""
    chunk = 0x8000
    groups, data = b"", b""
    data_start = 0x200
    for number, start in enumerate(range(0, len(image), chunk)):
        part = image[start : start + chunk]
        packed_size = 0
        if number in seeds:
            half = chunk // 2
            part = struct.pack(">I", half) + part[:half] + struct.pack(">I", half | 1 << 31) + seeds[number]
            packed_size = len(part)
        stored = pack(part)
        is_packed = method > 0 and len(stored) < len(part)
        if not any(part):
            stored, is_packed = b"", False
        elif not is_packed:
            stored = part
        place = (data_start + len(data)) // 4
        groups += struct.pack(">III", place, len(stored) | is_packed << 31, packed_size)
        data += padded(stored, 4)
    areas, groups_packed = pack(struct.pack(">QQII", 0x80, len(image) - 0x80, 0, len(groups) // 12)), pack(groups)
    areas_start = data_start + len(data)
    disc = struct.pack(">IIiI", 1, method, 5, chunk) + image[:0x80] + struct.pack(">IIQ20x", 0, 0, 0)
    disc += struct.pack(">IQI", 1, areas_start, len(areas))
    disc += struct.pack(">IQI", len(groups) // 12, areas_start + len(areas), len(groups_packed))
    disc += bytes([len(settings)]) + settings.ljust(7, b"\0")
    head = b"RVZ\x01" + struct.pack(">III20xQQ20x", 0x01000000, 0x00030000, len(disc), len(image), 0)
    return (head + disc).ljust(data_start, b"\0") + data + areas + groups_packed


def disc_filling(seed: bytes, skip: int, size: int) -> bytes:
    """The random filling on a GameCube disc, written like the description of the RVZ format."""
    words = list(struct.unpack(">17I", seed))
    while len(words) < 521:
        i = len(words)
        words.append((words[i - 17] << 23 ^ words[i - 16] >> 9 ^ words[i - 1]) & 0xFFFFFFFF)
    result = bytearray()
    rounds = 0
    while len(result) < skip + size:
        for i in range(32):
            words[i] ^= words[i + 521 - 32]
        for i in range(32, 521):
            words[i] ^= words[i - 32]
        rounds += 1
        if rounds >= 4:
            for word in words:
                result += bytes([word >> 24, word >> 18 & 255, word >> 8 & 255, word & 255])
    return bytes(result[skip : skip + size])
