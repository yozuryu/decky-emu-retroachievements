"""What the plugin keeps on disk: the RA account, the settings, RA's lists of games, and the hashes of the ROMs."""

import json
import os
import shutil
import time
from contextlib import suppress
from dataclasses import dataclass, field
from pathlib import Path
from threading import Lock
from typing import Any

from .ra_api import KeyRejected, RaApi, RaError

Setting = bool | str

LIST_MAX_AGE_SECONDS = 7 * 24 * 60 * 60
# What each setting can be. The first one is what it is at first.
SETTINGS: dict[str, tuple[Setting, ...]] = {
    "missable": (True, False),
    "story": (True, False),
    "launch": (True, False),
    "badge": (True, False),
    "badgeStyle": ("fold", "spine", "plain"),
    "badgeCorner": ("bottom-left", "bottom-right", "top-left", "top-right"),
    "badgeEdge": ("bottom", "top", "left", "right"),
    "badgeName": ("long", "short"),
}


def read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def write_json(path: Path, value: Any) -> None:
    """Replaces the file in one step. Only its owner can read it."""
    path.parent.mkdir(parents=True, exist_ok=True)
    temporary = path.with_name(f"{path.name}.tmp")
    temporary.unlink(missing_ok=True)
    with os.fdopen(os.open(temporary, os.O_WRONLY | os.O_CREAT | os.O_EXCL, 0o600), "w", encoding="utf-8") as file:
        json.dump(value, file)
    temporary.replace(path)


@dataclass(frozen=True)
class Account:
    username: str
    key: str = field(repr=False)


class AccountFile:
    def __init__(self, path: Path) -> None:
        self._path = path

    def load(self) -> Account | None:
        saved = read_json(self._path)
        try:
            return Account(saved["username"], saved["key"])
        except (KeyError, TypeError):
            return None

    def save(self, account: Account) -> None:
        write_json(self._path, {"username": account.username, "key": account.key})

    def delete(self) -> None:
        self._path.unlink(missing_ok=True)


class SettingsFile:
    def __init__(self, path: Path) -> None:
        self._path = path

    def load(self) -> dict[str, Setting]:
        saved = read_json(self._path)
        return _settings(saved if isinstance(saved, dict) else {})

    def save(self, settings: dict[str, Setting]) -> None:
        write_json(self._path, _settings(settings))


@dataclass(frozen=True)
class Game:
    id: int
    title: str
    achievements: int
    points: int


@dataclass(frozen=True)
class GameList:
    fetched: float
    by_hash: dict[str, Game]
    games: list[Game]


class GameLists:
    """RA's games by system. RA asks for these lists to be cached, so they are kept for a week."""

    def __init__(self, folder: Path, api: RaApi) -> None:
        self._folder = folder
        self._api = api
        self._loaded: dict[int, GameList] = {}
        self._lock = Lock()  # so two pages opened quickly do not download the same list twice

    def find(self, system_id: int, hash: str, key: str) -> Game | None:
        return self._list(system_id, key).by_hash.get(hash)

    def clear(self) -> None:
        with self._lock:
            self._loaded.clear()
            shutil.rmtree(self._folder, ignore_errors=True)

    def subsets(self, system_id: int, game_id: int, key: str) -> list[tuple[int, str]]:
        """The id and name of each extra set of achievements for a game.

        RA lists them as games of their own, titled "Game [Subset - Name]".
        """
        games = self._list(system_id, key).games
        titles = next((_titles(game.title) for game in games if game.id == game_id), set())
        subsets = []
        for game in games:
            base, separator, name = game.title.partition(" [Subset - ")
            if separator and game.achievements and titles & _titles(base):
                subsets.append((game.id, name.removesuffix("]")))
        return subsets

    def _list(self, system_id: int, key: str) -> GameList:
        with self._lock:
            path = self._folder / f"{system_id}.json"
            known = self._loaded.get(system_id) or _parse(read_json(path))
            if known is None or not 0 <= time.time() - known.fetched < LIST_MAX_AGE_SECONDS:
                try:
                    known = self._download(system_id, key, path)
                except KeyRejected:
                    raise
                except RaError:
                    # An old list still identifies nearly every game, so it is better than none.
                    if known is None:
                        raise
            self._loaded[system_id] = known
            return known

    def _download(self, system_id: int, key: str, path: Path) -> GameList:
        answer = self._api.games(system_id, key)
        try:
            games = [
                [game["ID"], game["Title"], game["NumAchievements"], game["Points"], game["Hashes"]] for game in answer
            ]
        except (KeyError, TypeError):
            raise RaError("unexpected answer") from None
        saved = {"fetched": time.time(), "games": games}
        parsed = _parse(saved)
        if parsed is None:
            raise RaError("unexpected answer")
        with suppress(OSError):  # without space to keep it, the list still works until the plugin restarts
            write_json(path, saved)
        return parsed


class Hashes:
    """The hashes of the files that were read before, so that a large one is read only once."""

    def __init__(self, path: Path, version: str) -> None:
        self._path = path
        self._version = version  # a new version of the plugin may hash a file differently
        self._files: dict[str, tuple[int, int, list[tuple[int, str]]]] = {}
        self._lock = Lock()  # the player may clear them while a game is being checked
        saved = read_json(path)
        with suppress(AttributeError, KeyError, TypeError, ValueError):
            if saved["version"] == version:
                self._files = {
                    name: (int(size), int(changed), [(int(system), str(hash)) for system, hash in hashes])
                    for name, (size, changed, hashes) in saved["files"].items()
                }

    def __len__(self) -> int:
        return len(self._files)

    def get(self, file: Path) -> list[tuple[int, str]] | None:
        """The file's hash for each system it may be for, or None if it is new or has changed."""
        info = file.stat()
        size, changed, hashes = self._files.get(str(file), (0, 0, None))
        return hashes if (size, changed) == (info.st_size, info.st_mtime_ns) else None

    def keep(self, file: Path, hashes: list[tuple[int, str]]) -> None:
        info = file.stat()
        with self._lock:
            self._files[str(file)] = (info.st_size, info.st_mtime_ns, hashes)
            with suppress(OSError):  # without space to keep them, they still work until the plugin restarts
                write_json(self._path, {"version": self._version, "files": self._files})

    def clear(self) -> None:
        with self._lock:
            self._files.clear()
            self._path.unlink(missing_ok=True)


def _settings(given: dict[str, Any]) -> dict[str, Setting]:
    return {
        name: next((choice for choice in choices if choice == given.get(name)), choices[0])
        for name, choices in SETTINGS.items()
    }


def _titles(title: str) -> set[str]:
    """RA writes two versions that share something as "Red Version | Blue Version"."""
    return {part.strip() for part in title.split("|")}


def _parse(saved: Any) -> GameList | None:
    try:
        by_hash: dict[str, Game] = {}
        games = []
        for id, title, achievements, points, hashes in saved["games"]:
            game = Game(id, title, achievements, points)
            games.append(game)
            by_hash.update({hash.lower(): game for hash in hashes})
        return GameList(float(saved["fetched"]), by_hash, games)
    except (AttributeError, KeyError, TypeError, ValueError):
        return None
