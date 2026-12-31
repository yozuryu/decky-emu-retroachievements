"""The RetroAchievements web API.

The API takes the key in the address, so nothing here logs an address or puts one in an error.
"""

import json
from http.client import HTTPException
from ssl import SSLContext
from typing import Any
from urllib.error import HTTPError
from urllib.parse import urlencode
from urllib.request import Request, urlopen

BASE_URL = "https://retroachievements.org/API/"
TIMEOUT_SECONDS = 30
MOST_RESULTS = 500  # RA gives no more than this in one answer


class RaError(Exception):
    """RetroAchievements could not answer."""


class KeyRejected(RaError):
    pass


class UnknownUser(RaError):
    pass


class NothingFound(RaError):
    """RA's answer when, for example, a game has no leaderboards."""


class RaApi:
    def __init__(self, ssl_context: SSLContext | None, user_agent: str) -> None:
        self._ssl_context = ssl_context
        self._user_agent = user_agent  # RA refuses Python's default one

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
        try:
            with urlopen(request, timeout=TIMEOUT_SECONDS, context=self._ssl_context) as response:
                return json.load(response)
        except HTTPError as error:
            if error.code == 401:
                raise KeyRejected from None
            if error.code == 404:
                raise UnknownUser from None
            if error.code == 422:
                raise NothingFound from None
            raise RaError(f"HTTP {error.code}") from None
        except (OSError, HTTPException, ValueError) as error:
            raise RaError(type(error).__name__) from None
