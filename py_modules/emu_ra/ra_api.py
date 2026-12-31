"""The RetroAchievements web API.

The API takes the key in the address, so nothing here logs an address or puts one in an error.
"""

import json
import time
from collections import deque
from http.client import HTTPException
from ssl import SSLContext
from threading import Lock
from typing import Any
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE_URL = "https://retroachievements.org/API/"
TIMEOUT_SECONDS = 30
# RA does not publish the limit of this API. Its newer one allows 60 a minute, so this stays at half of that.
MOST_REQUESTS_PER_MINUTE = 30
PAUSE_SECONDS = 60  # after RA says it is too busy, unless it says how long
LONGEST_PAUSE_SECONDS = 60 * 60
MOST_RESULTS = 500  # RA gives no more than this in one answer


class RaError(Exception):
    """RetroAchievements could not answer."""


class KeyRejected(RaError):
    pass


class UnknownUser(RaError):
    pass


class NothingFound(RaError):
    """RA's answer when, for example, a game has no leaderboards."""


class _Pace:
    """Spreads requests out, and stops them for a while when RA is too busy."""

    def __init__(self) -> None:
        self._recent: deque[float] = deque(maxlen=MOST_REQUESTS_PER_MINUTE)
        self._paused_until = 0.0
        self._lock = Lock()
        self.is_full = False  # while a request waits because too many were sent in the last minute

    def wait_for_turn(self) -> None:
        with self._lock:
            wait = self._recent[0] + 60 - time.monotonic() if len(self._recent) == MOST_REQUESTS_PER_MINUTE else 0
            if wait > 0:
                self.is_full = True
                time.sleep(wait)
                self.is_full = False
            now = time.monotonic()
            if now < self._paused_until:
                raise RaError("waiting because RA was too busy")
            self._recent.append(now)

    def pause(self, retry_after: str | None) -> None:
        seconds = int(retry_after) if retry_after and retry_after.isdecimal() else PAUSE_SECONDS
        self._paused_until = time.monotonic() + min(seconds, LONGEST_PAUSE_SECONDS)


class RaApi:
    def __init__(self, ssl_context: SSLContext | None, user_agent: str) -> None:
        self._pace = _Pace()
        self._ssl_context = ssl_context
        self._user_agent = user_agent  # RA refuses Python's default one

    @property
    def is_waiting(self) -> bool:
        """Whether a request is held back to stay within the limit."""
        return self._pace.is_full

    def user_name(self, username: str, key: str) -> str:
        """The user's name as RA writes it. Fails if the key or the user is not valid."""
        try:
            name = self._get("API_GetUserProfile.php", key, u=username)["User"]
        except (KeyError, TypeError):
            raise UnknownUser from None
        return str(name)

    def games(self, system_id: int, key: str) -> list[dict[str, Any]]:
        """Every game RA knows for a system, with its hashes. Large, so callers must keep it."""
        games = self._get("API_GetGameList.php", key, i=system_id, h=1)
        if not isinstance(games, list):
            raise RaError("unexpected answer")
        return games

    def progress(self, game_id: int, username: str, key: str) -> Any:
        """A game, its achievements, and which of them a user has."""
        return self._get("API_GetGameInfoAndUserProgress.php", key, g=game_id, u=username, a=1)

    def recently_played(self, username: str, key: str) -> Any:
        """The last 50 games a user played, the most RA gives at once."""
        return self._get("API_GetUserRecentlyPlayedGames.php", key, u=username, c=50)

    def median_times(self, game_id: int, key: str) -> Any:
        return self._get("API_GetGameProgression.php", key, i=game_id)

    def comments(self, game_id: int, count: int, key: str) -> Any:
        """Newest first."""
        return self._get("API_GetComments.php", key, t=1, i=game_id, c=count, sort="-submitted")

    def latest_masters(self, game_id: int, key: str) -> Any:
        return self._get("API_GetGameRankAndScore.php", key, g=game_id, t=1)

    def high_scores(self, game_id: int, key: str) -> Any:
        return self._get("API_GetGameRankAndScore.php", key, g=game_id, t=0)

    def leaderboards(self, game_id: int, key: str) -> Any:
        return self._get("API_GetGameLeaderboards.php", key, i=game_id, c=MOST_RESULTS)

    def user_leaderboards(self, game_id: int, username: str, key: str) -> Any:
        return self._get("API_GetUserGameLeaderboards.php", key, i=game_id, u=username, c=MOST_RESULTS)

    def followed_users(self, key: str) -> Any:
        """The users that the owner of the key follows."""
        return self._get("API_GetUsersIFollow.php", key, c=MOST_RESULTS)

    def unlocks(self, achievement_id: int, key: str) -> Any:
        """The latest unlocks of one achievement."""
        return self._get("API_GetAchievementUnlocks.php", key, a=achievement_id, c=MOST_RESULTS)

    def _get(self, endpoint: str, key: str, **parameters: str | int) -> Any:
        address = f"{BASE_URL}{endpoint}?{urlencode({**parameters, 'y': key})}"
        request = Request(address, headers={"User-Agent": self._user_agent})
        self._pace.wait_for_turn()
        try:
            with urlopen(request, timeout=TIMEOUT_SECONDS, context=self._ssl_context) as response:
                return json.load(response)
        except HTTPError as error:
            error.close()
            if error.code == 401:
                raise KeyRejected from None
            if error.code == 404:
                raise UnknownUser("HTTP 404") from None
            if error.code == 422:
                raise NothingFound("HTTP 422") from None
            if error.code == 429 or error.code >= 500:
                self._pace.pause(error.headers.get("Retry-After"))
            raise RaError(f"HTTP {error.code}") from None
        except (OSError, HTTPException, ValueError) as error:
            raise RaError(type(error).__name__) from None
