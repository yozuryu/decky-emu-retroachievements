"""The cartridge systems this plugin can identify, and how to tell which one a file is for."""

from collections.abc import Iterable
from dataclasses import dataclass
from pathlib import PurePath

from . import hashing


@dataclass(frozen=True)
class System:
    id: int  # RetroAchievements' id for the system
    name: str
    folders: tuple[str, ...]  # ROM folder names used by EmuDeck and ES-DE
    extensions: tuple[str, ...]  # only those that no other system uses
    hash: hashing.HashRule = hashing.whole_file


SYSTEMS = (
    System(1, "Mega Drive", ("genesis", "genesiswide", "megadrive", "megadrivejp"), ("md", "gen", "smd", "68k", "sgd")),
    System(2, "Nintendo 64", ("n64", "n64dd"), ("n64", "v64", "z64", "ndd"), hashing.nintendo_64),
    System(
        3,
        "SNES",
        ("snes", "sneshd", "snesna", "sfc", "satellaview", "sufami"),
        ("sfc", "smc", "fig", "swc", "bs"),
        hashing.snes,
    ),
    System(4, "Game Boy", ("gb",), ("gb", "dmg")),
    System(5, "Game Boy Advance", ("gba",), ("gba", "agb")),
    System(6, "Game Boy Color", ("gbc",), ("gbc", "cgb")),
    System(7, "NES", ("nes", "famicom"), ("nes", "unf", "unif"), hashing.nes),
    System(8, "PC Engine", ("pcengine", "tg16", "supergrafx"), ("pce", "sgx"), hashing.pc_engine),
    System(10, "32X", ("sega32x", "sega32xjp", "sega32xna"), ("32x",)),
    System(11, "Master System", ("mastersystem",), ("sms",)),
    System(13, "Atari Lynx", ("atarilynx",), ("lnx", "lyx"), hashing.lynx),
    System(14, "Neo Geo Pocket", ("ngp", "ngpc"), ("ngp", "ngc", "ngpc", "npc")),
    System(15, "Game Gear", ("gamegear",), ("gg",)),
    System(17, "Atari Jaguar", ("atarijaguar",), ("jag", "j64")),
    System(18, "Nintendo DS", ("nds",), ("nds",), hashing.nintendo_ds),
    System(23, "Magnavox Odyssey 2", ("odyssey2", "videopac"), ()),
    System(24, "Pokemon Mini", ("pokemini",), ("min",)),
    System(25, "Atari 2600", ("atari2600",), ("a26",)),
    System(28, "Virtual Boy", ("virtualboy",), ("vb", "vboy")),
    System(29, "MSX", ("msx", "msx1", "msx2", "msxturbor"), ("mx1", "mx2")),
    System(33, "SG-1000", ("sg-1000",), ("sg",)),
    System(44, "ColecoVision", ("colecovision",), ("col",)),
    System(45, "Intellivision", ("intellivision",), ("int",)),
    System(46, "Vectrex", ("vectrex",), ("vec",)),
    System(51, "Atari 7800", ("atari7800",), ("a78",), hashing.atari_7800),
    System(53, "WonderSwan", ("wonderswan", "wonderswancolor"), ("ws", "wsc", "pc2")),
    System(57, "Fairchild Channel F", ("channelf",), ("chf",)),
    System(63, "Watara Supervision", ("supervision",), ("sv",)),
    System(69, "Mega Duck", ("megaduck",), ()),
    System(71, "Arduboy", ("arduboy",), ("hex",), hashing.arduboy),
    System(72, "WASM-4", ("wasm4",), ("wasm",)),
    System(73, "Arcadia 2001", ("arcadia",), ()),
    System(80, "Uzebox", ("uzebox",), ("uze",)),
    System(81, "Famicom Disk System", ("fds",), ("fds",), hashing.nes),
)

GAME_BOY, GAME_BOY_COLOR = (next(s for s in SYSTEMS if s.id == id) for id in (4, 6))
BY_ID = {system.id: system for system in SYSTEMS}
BY_FOLDER = {folder: system for system in SYSTEMS for folder in system.folders}
BY_EXTENSION = {extension: system for system in SYSTEMS for extension in system.extensions}

SHARED_EXTENSIONS = frozenset({"bin", "rom"})  # used by many systems, so only the folder tells them apart
CARTRIDGE_EXTENSIONS = frozenset(BY_EXTENSION) | SHARED_EXTENSIONS
UNSUPPORTED_EXTENSIONS = frozenset(
    "3ds 7z cci chd cia cso cue cxi dol elf gcm gdi gcz iso m3u nsp pbp pkg rar rpx rvz wad wbfs wua wux xci".split()
)


def extension(path: str) -> str:
    return PurePath(path).suffix[1:].lower()


def candidates(folder: PurePath, file_extension: str) -> list[System]:
    """The systems a file may be for, most likely first. Empty when nothing gives it away."""
    found: list[System] = []

    def add(systems: Iterable[System | None]) -> None:
        found.extend(system for system in systems if system and system not in found)

    if file_extension in CARTRIDGE_EXTENSIONS:
        parents = (part.lower() for part in reversed(folder.parts))
        add([next((BY_FOLDER[name] for name in parents if name in BY_FOLDER), None)])
        add([BY_EXTENSION.get(file_extension)])
    if GAME_BOY in found or GAME_BOY_COLOR in found:  # many games run on both, and RA lists each under only one
        add([GAME_BOY, GAME_BOY_COLOR])
    return found
