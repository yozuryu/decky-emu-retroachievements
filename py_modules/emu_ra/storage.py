"""What the plugin keeps on disk: the RA account, and RA's lists of games."""

import json
import os
import time
from contextlib import suppress
from dataclasses import dataclass, field
from pathlib import Path
from threading import Lock
from typing import Any

from .ra_api import KeyRejected, RaApi, RaError

LIST_MAX_AGE_SECONDS = 7 * 24 * 60 * 60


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
