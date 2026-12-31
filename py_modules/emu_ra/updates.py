"""Looks for a newer version of the plugin on GitHub. Decky does the installing."""

import json
import re
import time
from http.client import HTTPException
from ssl import SSLContext
from typing import Any
from urllib.error import HTTPError
from urllib.request import Request, urlopen

REPOSITORY = "yozuryu/decky-emu-retroachievements"
API_URL = f"https://api.github.com/repos/{REPOSITORY}/releases/latest"
TIMEOUT_SECONDS = 10
MAX_AGE_SECONDS = 24 * 60 * 60


class CheckFailed(Exception):
    """GitHub did not answer, or its latest release is not one the plugin can install."""


class Updates:
    def __init__(self, name: str, version: str, ssl_context: SSLContext | None, user_agent: str) -> None:
        self._name = name
        self._version = version
        self._ssl_context = ssl_context
        self._user_agent = user_agent
        self._latest: dict[str, str] | None = None
        self._checked = 0.0

    def newer(self, again: bool) -> dict[str, str] | None:
        """What Decky needs to install a newer version, or None. Asks GitHub once a day, unless it has to ask again."""
        if again or self._latest is None or time.monotonic() - self._checked > MAX_AGE_SECONDS:
            self._latest = self._release(self._ask())
            self._checked = time.monotonic()
        return self._latest if _numbers(self._latest["version"]) > _numbers(self._version) else None

    def _ask(self) -> Any:
        request = Request(API_URL, headers={"User-Agent": self._user_agent, "Accept": "application/vnd.github+json"})
        try:
            with urlopen(request, timeout=TIMEOUT_SECONDS, context=self._ssl_context) as response:
                return json.load(response)
        except HTTPError as error:
            error.close()
            raise CheckFailed(f"HTTP {error.code}") from None
        except (OSError, HTTPException, ValueError) as error:
            raise CheckFailed(str(error)) from None

    def _release(self, answer: Any) -> dict[str, str]:
        """Refuses anything doubtful, because Decky removes the old version before it checks the new one's hash."""
        file = f"{self._name}.zip"
        try:
            version = re.fullmatch(r"v(\d+\.\d+\.\d+)", answer["tag_name"], re.ASCII)
            digest = next(asset["digest"] for asset in answer["assets"] if asset["name"] == file)
            hash = re.fullmatch(r"sha256:([0-9a-f]{64})", digest)
        except (KeyError, TypeError, StopIteration):
            raise CheckFailed("unexpected answer") from None
        if not version or not hash:
            raise CheckFailed("unexpected version or hash")
        address = f"https://github.com/{REPOSITORY}/releases/download/v{version[1]}/{file}"
        return {"name": self._name, "version": version[1], "address": address, "hash": hash[1]}


def _numbers(version: str) -> tuple[int, ...]:
    return tuple(int(number) for number in version.split("."))
