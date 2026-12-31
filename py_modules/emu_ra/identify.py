"""Works out which RetroAchievements game a shortcut launches."""

import zipfile
import zlib
from pathlib import Path
from threading import Lock
from typing import Any

from .hashing import NotAGame
from .ra_api import KeyRejected, RaError
from .roms import UnsupportedFile, find_rom, open_rom
from .storage import AccountFile, GameLists
from .systems import System, candidates


class Identifier:
    def __init__(self, account: AccountFile, lists: GameLists) -> None:
        self._account = account
        self._lists = lists
        self._hashes: dict[tuple[str, int, int], list[tuple[System, str]]] = {}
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
        except (NotAGame, OSError, RuntimeError, NotImplementedError, zipfile.BadZipFile, zlib.error, EOFError):
            # RuntimeError and NotImplementedError are zipfile's errors for passwords and rare compression.
            return {"state": "unreadable", "reason": "damaged"}

    def _hash(self, rom: Path) -> list[tuple[System, str]]:
        info = rom.stat()
        known_as = (str(rom), info.st_size, info.st_mtime_ns)
        if known_as not in self._hashes:
            with open_rom(rom) as (file, extension):
                hashes = []
                for system in candidates(rom.parent, extension):
                    file.seek(0)
                    try:
                        hashes.append((system, system.hash(file)))
                    except NotAGame:
                        continue
                if not hashes and candidates(rom.parent, extension):
                    raise NotAGame
            self._hashes[known_as] = hashes
        return self._hashes[known_as]
