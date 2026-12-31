"""What RetroAchievements knows about one game, in the parts the game page shows.

progress    the game, its achievements, and which of them the player has
friends     players the player follows, and the progress of those who play the game too
community   comments, best players and leaderboards
times       how long the game usually takes

Every answer is kept on disk, so a page can show the last known details at once.
"""

import shutil
import time
from collections.abc import Callable, Iterator
from contextlib import contextmanager, suppress
from datetime import UTC, datetime
from pathlib import Path
from threading import Lock
from typing import Any

from .ra_api import NothingFound, RaApi, RaError
from .storage import Account, AccountFile, GameLists, read_json, write_json

MEDIA_URL = "https://media.retroachievements.org"
PLACEHOLDER_IMAGES = ("/Images/000001.png", "/Images/000002.png")  # RA's pictures for "no image yet"
MINUTE = 60
HOUR = 60 * MINUTE
MOST_FRIENDS = 5  # each one costs a request for every set
MOST_COMMENTS = 24


class Details:
    def __init__(self, folder: Path, version: str, account: AccountFile, lists: GameLists, api: RaApi) -> None:
        self._folder = folder
        self._version = version  # the interface of a new version may expect other details
        self._account = account
        self._lists = lists
        self._api = api
        self._parts: dict[str, tuple[int, Callable[[Account, int, int], Any]]] = {
            "progress": (MINUTE, self._progress),
            "friends": (6 * HOUR, self._friends),
            "community": (HOUR, self._community),
            "times": (24 * HOUR, self._times),
        }
        # The same for every game.
        self._followed: tuple[Account, float, set[str]] | None = None
        self._recent: tuple[Account, float, dict[int, int]] | None = None
        # One request per part at a time. "friends" asks for "progress" while it waits, never the other way round.
        self._locks = {part: Lock() for part in self._parts}

    def saved(self, part: str, game_id: int) -> Any:
        account = self._account.load()
        saved = self._read(part, game_id, account) if account else None
        return saved["data"] if saved else None

    def load(self, part: str, system_id: int, game_id: int) -> Any:
        """Details no older than the part allows. Raises RaError if RA does not give them."""
        max_age, fetch = self._parts[part]
        account = self._account.load()
        if account is None:
            raise RaError("signed out")
        with self._locks[part]:
            saved = self._read(part, game_id, account)
            if saved and 0 <= time.time() - saved["fetched"] < max_age:
                return saved["data"]
            with _expected_answers():
                data = fetch(account, system_id, game_id)
            if self._account.load() == account:
                with suppress(OSError):  # the details can still be shown when they cannot be kept
                    saved = {
                        "version": self._version,
                        "username": account.username,
                        "fetched": time.time(),
                        "data": data,
                    }
                    write_json(self._path(part, game_id), saved)
            return data

    def player(self, system_id: int, game_id: int, username: str) -> list[dict[str, Any]]:
        """What another player unlocked, by set. Raises RaError if RA does not say."""
        account = self._account.load()
        if account is None:
            raise RaError("signed out")
        with _expected_answers():
            sets: list[dict[str, Any]] = self._player(account, system_id, game_id, username)["sets"]
            return sets

    def forget(self) -> None:
        shutil.rmtree(self._folder, ignore_errors=True)

    def _path(self, part: str, game_id: int) -> Path:
        if part not in self._parts:
            raise ValueError(part)
        return self._folder / f"{int(game_id)}-{part}.json"

    def _read(self, part: str, game_id: int, account: Account) -> Any:
        saved = read_json(self._path(part, game_id))
        try:
            usable = saved["version"] == self._version and saved["username"] == account.username
            return {"fetched": float(saved["fetched"]), "data": saved["data"]} if usable else None
        except (KeyError, TypeError, ValueError):
            return None

    def _progress(self, account: Account, system_id: int, game_id: int) -> Any:
        game = self._api.progress(game_id, account.username, account.key)
        sets = self._sets(account, system_id, game_id, account.username, game)
        return {
            "username": account.username,
            "boxArt": _image(game["ImageBoxArt"]),
            "screenshots": [_image(game["ImageTitle"]), _image(game["ImageIngame"])],
            "developer": game["Developer"],
            "publisher": game["Publisher"],
            "genre": game["Genre"],
            "released": _seconds(game["Released"]),
            "releasedPrecision": game["ReleasedAtGranularity"],
            "players": game["NumDistinctPlayers"],
            "playtime": game["UserTotalPlaytime"],
            "lastPlayed": self._last_played(account, sets),
            "award": game["HighestAwardKind"],
            "forumTopic": game["ForumTopicID"],
            "sets": sets,
        }

    def _last_played(self, account: Account, sets: list[dict[str, Any]]) -> int | None:
        """When the player last played the game or one of its subsets, or else last unlocked something in them."""
        played: list[int] = []
        with suppress(RaError), _expected_answers():
            recent = self._recently_played(account)
            played = [recent[one["id"]] for one in sets if one["id"] in recent]
        unlocked = [item["unlocked"] for one in sets for item in one["achievements"] if item["unlocked"]]
        return max(played or unlocked, default=None)

    def _recently_played(self, account: Account) -> dict[int, int]:
        if self._recent:
            owner, fetched, played = self._recent
            if owner == account and 0 <= time.time() - fetched < MINUTE:
                return played
        games = self._api.recently_played(account.username, account.key)
        played = {game["GameID"]: seconds for game in games if (seconds := _seconds(game["LastPlayed"]))}
        self._recent = (account, time.time(), played)
        return played

    def _sets(self, account: Account, system_id: int, game_id: int, player: str, game: Any) -> list[dict[str, Any]]:
        """The game's own set, from what RA already said about the player's progress, and its subsets."""
        subsets = self._lists.subsets(system_id, game_id, account.key)
        return [
            _achievement_set(game, None),
            *(_achievement_set(self._api.progress(id, player, account.key), name) for id, name in subsets),
        ]

    def _player(self, account: Account, system_id: int, game_id: int, player: str) -> dict[str, Any]:
        """The time another player spent in a game, and what they unlocked by set."""
        game = self._api.progress(game_id, player, account.key)
        sets = self._sets(account, system_id, game_id, player, game)
        for one in sets:
            one["achievements"] = [item for item in one["achievements"] if item["unlocked"]]
        return {"username": player, "playtime": game["UserTotalPlaytime"], "sets": sets}

    def _friends(self, account: Account, system_id: int, game_id: int) -> Any:
        followed = self._followed_players(account)
        everyone = sorted(followed, key=str.lower)
        progress = self.load("progress", system_id, game_id)
        achievements = progress["sets"][0]["achievements"]
        if not achievements or not followed:
            return {"followed": everyone, "played": [], "friends": []}
        # RA cannot list the followed players of one game. Nearly everyone who plays it has its most common achievement,
        # so the players who unlocked that one are compared with the followed ones.
        most_common = max(achievements, key=lambda achievement: achievement["rate"])
        unlocks = self._api.unlocks(most_common["id"], account.key)["Unlocks"]
        players = list(dict.fromkeys(unlock["User"] for unlock in unlocks if unlock["User"] in followed))
        friends = [self._player(account, system_id, game_id, player) for player in players[:MOST_FRIENDS]]
        return {"followed": everyone, "played": players, "friends": friends}

    def _followed_players(self, account: Account) -> set[str]:
        if self._followed:
            owner, fetched, players = self._followed
            if owner == account and 0 <= time.time() - fetched < 6 * HOUR:
                return players
        players = {user["User"] for user in self._api.followed_users(account.key)["Results"]}
        self._followed = (account, time.time(), players)
        return players

    def _community(self, account: Account, _system_id: int, game_id: int) -> Any:
        comments = self._api.comments(game_id, MOST_COMMENTS, account.key)
        boards = self._api.leaderboards(game_id, account.key)["Results"]
        own = {}
        if boards:
            with suppress(NothingFound):
                entries = self._api.user_leaderboards(game_id, account.username, account.key)["Results"]
                own = {board["ID"]: board["UserEntry"] for board in entries}
        return {
            "comments": [
                {"username": item["User"], "text": item["CommentText"], "time": _seconds(item["Submitted"])}
                for item in comments["Results"]
            ],
            "totalComments": comments["Total"],
            "latestMasters": [_ranked(user) for user in self._api.latest_masters(game_id, account.key)],
            "highScores": [_ranked(user) for user in self._api.high_scores(game_id, account.key)],
            "leaderboards": [
                {
                    "id": board["ID"],
                    "title": board["Title"].strip(),
                    "description": board["Description"],
                    "best": _entry(board.get("TopEntry")),
                    "own": _entry(own.get(board["ID"])),
                }
                for board in boards
            ],
        }

    def _times(self, account: Account, _system_id: int, game_id: int) -> Any:
        times = self._api.median_times(game_id, account.key)
        return {
            "beat": times["MedianTimeToBeatHardcore"] or times["MedianTimeToBeat"],
            "master": times["MedianTimeToMaster"] or times["MedianTimeToComplete"],
        }


@contextmanager
def _expected_answers() -> Iterator[None]:
    try:
        yield
    except (AttributeError, KeyError, TypeError, ValueError) as error:
        raise RaError(f"unexpected answer ({type(error).__name__})") from None


def _achievement_set(game: Any, name: str | None) -> dict[str, Any]:
    # An empty list is how PHP writes an empty object.
    achievements = game["Achievements"].values() if game["Achievements"] else []
    players = max(1, game["NumDistinctPlayers"])
    return {
        "id": game["ID"],
        "name": name,
        "achievements": [
            {
                "id": item["ID"],
                "title": item["Title"],
                "description": item["Description"],
                "points": item["Points"],
                "type": item.get("Type"),
                "badge": f"{MEDIA_URL}/Badge/{item['BadgeName']}.png",
                "lockedBadge": f"{MEDIA_URL}/Badge/{item['BadgeName']}_lock.png",
                "rate": min(100, 100 * item["NumAwarded"] / players),
                "hardcoreRate": min(100, 100 * item["NumAwardedHardcore"] / players),
                "unlocked": _seconds(item.get("DateEarned") or item.get("DateEarnedHardcore")),
                "hardcore": bool(item.get("DateEarnedHardcore")),
            }
            for item in sorted(achievements, key=lambda item: item["DisplayOrder"])
        ],
    }


def _ranked(user: Any) -> dict[str, Any]:
    return {"username": user["User"], "points": user["TotalScore"], "time": _seconds(user["LastAward"])}


def _entry(entry: Any) -> dict[str, Any] | None:
    return entry and {"username": entry["User"], "score": entry["FormattedScore"], "rank": entry.get("Rank", 1)}


def _image(path: str | None) -> str | None:
    return f"{MEDIA_URL}{path}" if path and path not in PLACEHOLDER_IMAGES else None


def _seconds(date: str | None) -> int | None:
    """RA writes dates in UTC, with or without saying so."""
    if not date:
        return None
    parsed = datetime.fromisoformat(date)
    return int((parsed if parsed.tzinfo else parsed.replace(tzinfo=UTC)).timestamp())
