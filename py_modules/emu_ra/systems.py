"""The systems this plugin can identify, and how to tell which one a file is for."""

from dataclasses import dataclass
from pathlib import PurePath

from . import disc_hashing, hashing


@dataclass(frozen=True)
class System:
    id: int  # RetroAchievements' id for the system
    name: str
    folders: tuple[str, ...]  # ROM folder names used by EmuDeck and ES-DE
    extensions: tuple[str, ...] = ()  # only those that no other system uses
    hash: hashing.HashRule | None = hashing.whole_file
    disc_hash: disc_hashing.DiscRule | None = None


def _disc_system(id: int, name: str, folders: tuple[str, ...], disc_hash: disc_hashing.DiscRule) -> System:
    return System(id, name, folders, hash=None, disc_hash=disc_hash)


CARTRIDGE_SYSTEMS = (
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
    System(23, "Magnavox Odyssey 2", ("odyssey2", "videopac")),
    System(24, "Pokemon Mini", ("pokemini",), ("min",)),
    System(25, "Atari 2600", ("atari2600",), ("a26",)),
    System(28, "Virtual Boy", ("virtualboy",), ("vb", "vboy")),
    System(29, "MSX", ("msx", "msx1", "msx2", "msxturbor"), ("mx1", "mx2", "ri")),
    System(33, "SG-1000", ("sg-1000",), ("sg",)),
    System(37, "Amstrad CPC", ("amstradcpc", "gx4000"), ("cpr", "cdt")),
    System(38, "Apple II", ("apple2",), ("woz",)),
    System(44, "ColecoVision", ("colecovision",), ("col",)),
    System(45, "Intellivision", ("intellivision",), ("int",)),
    System(46, "Vectrex", ("vectrex",), ("vec",)),
    System(47, "PC-8000/8800", ("pc88",)),
    System(51, "Atari 7800", ("atari7800",), ("a78",), hashing.atari_7800),
    System(53, "WonderSwan", ("wonderswan", "wonderswancolor"), ("ws", "wsc", "pc2")),
    System(57, "Fairchild Channel F", ("channelf",), ("chf",)),
    System(63, "Watara Supervision", ("supervision",), ("sv",)),
    System(69, "Mega Duck", ("megaduck",)),
    System(71, "Arduboy", ("arduboy",), ("hex",), hashing.arduboy),
    System(72, "WASM-4", ("wasm4",), ("wasm",)),
    System(73, "Arcadia 2001", ("arcadia",)),
    System(74, "Interton VC 4000", ("vc4000",)),
    System(75, "Elektor TV Games Computer", ("elektor",), ("pgm", "tvc")),
    System(78, "Nintendo DSi", (), ("dsi",), hashing.nintendo_ds),
    System(80, "Uzebox", ("uzebox",), ("uze",)),
    System(81, "Famicom Disk System", ("fds",), ("fds",), hashing.nes),
)

# In the order they are tried when the folder does not say which system a disc is for.
DISC_SYSTEMS = (
    _disc_system(12, "PlayStation", ("psx",), disc_hashing.playstation),
    _disc_system(21, "PlayStation 2", ("ps2",), disc_hashing.playstation_2),
    System(41, "PSP", ("psp",), disc_hash=disc_hashing.psp),
    _disc_system(40, "Dreamcast", ("dreamcast",), disc_hashing.dreamcast),
    _disc_system(9, "Sega CD", ("segacd", "megacd", "megacdjp"), disc_hashing.sega_cd),
    _disc_system(39, "Saturn", ("saturn", "saturnjp"), disc_hashing.saturn),
    _disc_system(16, "GameCube", ("gc", "gamecube"), disc_hashing.gamecube),
    _disc_system(19, "Wii", ("wii",), disc_hashing.wii),
    _disc_system(76, "PC Engine CD", ("pcenginecd", "tg-cd"), disc_hashing.pc_engine_cd),
    _disc_system(49, "PC-FX", ("pcfx",), disc_hashing.pc_fx),
    _disc_system(43, "3DO", ("3do",), disc_hashing.three_do),
    _disc_system(56, "Neo Geo CD", ("neogeocd", "neogeocdjp"), disc_hashing.neo_geo_cd),
    _disc_system(77, "Atari Jaguar CD", ("atarijaguarcd",), disc_hashing.jaguar_cd),
)
ARCADE = System(
    27,
    "Arcade",
    ("arcade", "mame", "mame-advmame", "fba", "fbneo", "cps", "cps1", "cps2", "cps3", "neogeo"),
    ("neo",),
    hashing.neo_geo,
)

SYSTEMS = (*CARTRIDGE_SYSTEMS, *DISC_SYSTEMS, ARCADE)
BY_ID = {system.id: system for system in SYSTEMS}
BY_FOLDER = {folder: system for system in SYSTEMS for folder in system.folders}
BY_EXTENSION = {extension: system for system in SYSTEMS for extension in system.extensions}

# RA lists some games under only one of two systems that can both play them.
RELATED = ((BY_ID[4], BY_ID[6]), (BY_ID[18], BY_ID[78]))

# Used by many systems, so only the folder tells them apart.
SHARED_EXTENSIONS = frozenset("bin rom dsk cas do po nib d88 t88 cmt pbp".split())
CARTRIDGE_EXTENSIONS = frozenset(BY_EXTENSION) | SHARED_EXTENSIONS
ARCHIVE_EXTENSIONS = frozenset({"zip", "7z"})
DISC_EXTENSIONS = frozenset("iso cue gdi chd cso ciso gcm gcz rvz wia wbfs wad".split())
RAW_DISC_EXTENSIONS = frozenset({"bin", "img"})
UNSUPPORTED_EXTENSIONS = frozenset("3ds ccd cci cdi cia cxi dol elf mdf mds nsp pkg rar rpx wua wux xci zso".split())
ROM_EXTENSIONS = (
    CARTRIDGE_EXTENSIONS | ARCHIVE_EXTENSIONS | DISC_EXTENSIONS | RAW_DISC_EXTENSIONS | UNSUPPORTED_EXTENSIONS | {"m3u"}
)


def extension(path: str) -> str:
    return PurePath(path).suffix[1:].lower()


def system_of_folder(folder: PurePath) -> System | None:
    """The system that a folder, or the closest folder around it, is named after."""
    return next((BY_FOLDER[part.lower()] for part in reversed(folder.parts) if part.lower() in BY_FOLDER), None)


def candidates(folder: PurePath, file_extension: str) -> list[System]:
    """The systems a cartridge file may be for, most likely first. Empty when nothing gives it away."""
    if file_extension not in CARTRIDGE_EXTENSIONS:
        return []
    found = [system_of_folder(folder), BY_EXTENSION.get(file_extension)]
    found += [system for pair in RELATED if set(pair) & set(found) for system in pair]
    return [system for system in dict.fromkeys(found) if system and system.hash]
