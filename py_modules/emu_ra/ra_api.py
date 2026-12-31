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


class RaError(Exception):
    """RetroAchievements could not answer."""


class KeyRejected(RaError):
    pass


class UnknownUser(RaError):
    pass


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
            raise RaError(f"HTTP {error.code}") from None
        except (OSError, HTTPException, ValueError) as error:
            raise RaError(type(error).__name__) from None
