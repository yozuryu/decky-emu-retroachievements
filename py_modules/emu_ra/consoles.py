"""Says which console a shortcut's game is for, going only by its launch command. No file is opened."""

from collections.abc import Iterable
from pathlib import PurePath

from .roms import find_rom, split_command
from .systems import BY_EXTENSION, BY_FOLDER, System, extension

# Those whose games the plugin cannot identify, mostly as RA has no achievements for them. RA has no number for those
# below zero.
OTHER_SYSTEMS = (
    System(-1, "Switch", ("switch",), ("nsp", "xci")),
    System(-2, "PlayStation Vita", ("psvita",)),
    System(-3, "Xbox 360", ("xbox360",)),
    System(20, "Wii U", ("wiiu",), ("wua", "wux", "rpx")),
    System(22, "Xbox", ("xbox",)),
    System(26, "DOS", ("dos",)),
    System(27, "Arcade", ("atomiswave", "model2", "model3", "naomi", "naomi2", "naomigd")),
    System(30, "Commodore 64", ("c64",)),
    System(31, "ZX81", ("zx81",)),
    System(32, "Oric", ("oric",)),
    System(34, "VIC-20", ("vic20",)),
    System(35, "Amiga", ("amiga", "amiga600", "amiga1200")),
    System(36, "Atari ST", ("atarist",)),
    System(42, "Philips CD-i", ("cdimono1",)),
    System(48, "PC-9800", ("pc98",)),
    System(50, "Atari 5200", ("atari5200",)),
    System(52, "Sharp X68000", ("x68000",)),
    System(55, "Super Cassette Vision", ("scv",)),
    System(58, "FM Towns", ("fmtowns",)),
    System(59, "ZX Spectrum", ("zxspectrum",)),
    System(60, "Game & Watch", ("gameandwatch",)),
    System(62, "Nintendo 3DS", ("n3ds", "3ds"), ("3ds", "cci", "cia", "cxi")),
    System(64, "Sharp X1", ("x1",)),
    System(65, "TIC-80", ("tic80",)),
    System(66, "Thomson TO8", ("to8",)),
    System(82, "PlayStation 3", ("ps3",)),
)
FOLDERS = BY_FOLDER | {folder: system for system in OTHER_SYSTEMS for folder in system.folders}
EXTENSIONS = BY_EXTENSION | {kind: system for system in OTHER_SYSTEMS for kind in system.extensions}
ROMS = "roms"


def console_of(command: str) -> int | None:
    """The id of the console, or None if nothing in the command gives it away."""
    rom = find_rom(command)
    if rom:
        system = _named(reversed(rom.parent.parts)) or EXTENSIONS.get(extension(rom.name))
        return system.id if system else None
    # Some games are a folder, or a kind of file that nothing else uses.
    for word in reversed(split_command(command)[1:]):
        parts = PurePath(word).parts
        if ROMS in parts and (system := _named(parts[parts.index(ROMS) + 1 :][:1])):
            return system.id
    return None


def _named(folders: Iterable[str]) -> System | None:
    """The console of the first folder that is named after one."""
    return next((FOLDERS[name.lower()] for name in folders if name.lower() in FOLDERS), None)
