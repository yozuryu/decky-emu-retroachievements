"""Works out which RetroAchievements game a shortcut launches."""

from pathlib import Path
from threading import Lock
from typing import Any

from . import hashing
from .discs import first_in_playlist, open_disc
from .hashing import NotAGame
from .ra_api import KeyRejected, RaError
from .roms import find_rom, open_rom
from .storage import AccountFile, GameLists, Hashes
from .systems import (
    ARCADE,
    ARCHIVE_EXTENSIONS,
    BY_ID,
    DISC_EXTENSIONS,
    DISC_SYSTEMS,
    RAW_DISC_EXTENSIONS,
    System,
    candidates,
    extension,
    system_of_folder,
)
from .unpack import DAMAGED, UnsupportedFile

_DAMAGED: tuple[type[Exception], ...] = (NotAGame, OSError, *DAMAGED)
_LARGEST_CARTRIDGE = 32 * 1024 * 1024  # a larger .bin in a folder without a system's name is taken for a disc


class Identifier:
    def __init__(self, account: AccountFile, lists: GameLists, hashes: Hashes) -> None:
        self._account = account
        self._lists = lists
        self._hashes = hashes
        self._lock = Lock()  # so two tabs opened quickly do not hash the same file twice

    def identify(self, command: str) -> dict[str, Any]:
        """Always gives exactly one of the states listed in docs/SPEC.md."""
        rom = find_rom(command)
        if rom is None:
            return {"state": "not-a-rom"}
        with self._lock:
            return {"file": rom.name, **self._identify_rom(rom)}

    def _identify_rom(self, rom: Path) -> dict[str, Any]:
        account = self._account.load()
        if account is None:
            return {"state": "signed-out"}
        try:
            hashes = self._hash(rom)
            if not hashes:
                return {"state": "unreadable", "reason": "unsupported"}
            for system, hash in hashes:
                game = self._lists.find(system.id, hash, account.key)
                if game:
                    return {
                        "state": "matched" if game.achievements else "no-set",
                        "game": {
                            "id": game.id,
                            "title": game.title,
                            "system": system.name,
                            "systemId": system.id,
                            "achievements": game.achievements,
                            "points": game.points,
                        },
                    }
            return {"state": "unknown-hash", "hash": hashes[0][1], "system": hashes[0][0].name}
        except KeyRejected:
            return {"state": "unavailable", "reason": "key-rejected"}
        except RaError:
            return {"state": "unavailable", "reason": "no-answer"}
        except FileNotFoundError:
            return {"state": "unreadable", "reason": "missing"}
        except UnsupportedFile:
            return {"state": "unreadable", "reason": "unsupported"}
        except _DAMAGED:
            return {"state": "unreadable", "reason": "damaged"}

    def _hash(self, rom: Path) -> list[tuple[System, str]]:
        if extension(rom.name) == "m3u":
            rom = first_in_playlist(rom)
        known = self._hashes.get(rom)
        if known is None:
            known = [(system.id, hash) for system, hash in _hash_file(rom)]
            self._hashes.keep(rom, known)
        return [(BY_ID[id], hash) for id, hash in known]


def _hash_file(rom: Path) -> list[tuple[System, str]]:
    """The file's hash for each system it may be for. Empty when the plugin cannot tell what it is."""
    kind = extension(rom.name)
    home = system_of_folder(rom.parent)
    if home is ARCADE and kind in ARCHIVE_EXTENSIONS:
        return [(ARCADE, hashing.arcade(rom.stem))]
    if kind in DISC_EXTENSIONS or (kind in RAW_DISC_EXTENSIONS and _is_disc(rom, home)):
        return [_hash_disc(rom, home)]

    found = []
    with open_rom(rom) as (file, kind):
        systems = candidates(rom.parent, kind)
        for system in systems:
            if system.hash:
                file.seek(0)
                try:
                    found.append((system, system.hash(file)))
                except NotAGame:
                    continue
    if systems and not found:
        raise NotAGame
    return found


def _is_disc(rom: Path, home: System | None) -> bool:
    return home.disc_hash is not None if home else rom.stat().st_size > _LARGEST_CARTRIDGE


def _hash_disc(rom: Path, home: System | None) -> tuple[System, str]:
    """Tries each system's rule. A rule only accepts discs of its own system."""
    with open_disc(rom) as disc:
        for system in dict.fromkeys((home, *DISC_SYSTEMS)):
            if system and system.disc_hash:
                try:
                    return system, system.disc_hash(disc)
                except NotAGame:
                    continue
    raise NotAGame if home and home.disc_hash else UnsupportedFile
