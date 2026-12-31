"""What the plugin keeps on disk: the RA account, and RA's lists of games."""

import json
import os
import time
from contextlib import suppress
from dataclasses import dataclass, field
from pathlib import Path
from typing import Any

from .ra_api import KeyRejected, RaApi, RaError

LIST_MAX_AGE_SECONDS = 7 * 24 * 60 * 60


def _read_json(path: Path) -> Any:
    try:
        return json.loads(path.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        return None


def _write_json(path: Path, value: Any) -> None:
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
        saved = _read_json(self._path)
        try:
            return Account(saved["username"], saved["key"])
        except (KeyError, TypeError):
            return None

    def save(self, account: Account) -> None:
        _write_json(self._path, {"username": account.username, "key": account.key})

    def delete(self) -> None:
        self._path.unlink(missing_ok=True)


@dataclass(frozen=True)
class Game:
    id: int
    title: str
    achievements: int
    points: int


class GameLists:
    """RA's games by hash. RA asks for these lists to be cached, so they are kept for a week."""

    def __init__(self, folder: Path, api: RaApi) -> None:
        self._folder = folder
        self._api = api
        self._loaded: dict[int, tuple[float, dict[str, Game]]] = {}

    def find(self, system_id: int, hash: str, key: str) -> Game | None:
        return self._games(system_id, key).get(hash)

    def _games(self, system_id: int, key: str) -> dict[str, Game]:
        path = self._folder / f"{system_id}.json"
        fetched, games = self._loaded.get(system_id) or _parse(_read_json(path)) or (0.0, None)
        if games is None or not 0 <= time.time() - fetched < LIST_MAX_AGE_SECONDS:
            try:
                answer = self._api.games(system_id, key)
                saved = {
                    "fetched": time.time(),
                    "games": [
                        [game["ID"], game["Title"], game["NumAchievements"], game["Points"], game["Hashes"]]
                        for game in answer
                    ],
                }
                fetched, games = _parse(saved) or (0.0, None)
                if games is None:
                    raise RaError("unexpected answer")
                with suppress(OSError):  # without space to keep it, the list still works until the plugin restarts
                    _write_json(path, saved)
            except KeyRejected:
                raise
            except (RaError, KeyError, TypeError) as error:
                if games is None:
                    raise error if isinstance(error, RaError) else RaError("unexpected answer") from None
                # An old list still identifies nearly every game, so it is better than none.
        self._loaded[system_id] = (fetched, games)
        return games


def _parse(saved: Any) -> tuple[float, dict[str, Game]] | None:
    try:
        games = {
            hash.lower(): Game(id, title, achievements, points)
            for id, title, achievements, points, hashes in saved["games"]
            for hash in hashes
        }
        return float(saved["fetched"]), games
    except (AttributeError, KeyError, TypeError, ValueError):
        return None
