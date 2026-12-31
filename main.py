import asyncio
import ssl
import time
from collections.abc import Callable
from contextlib import suppress
from pathlib import Path
from typing import Any

import certifi
import decky
from emu_ra.consoles import console_of
from emu_ra.details import Details
from emu_ra.identify import Identifier
from emu_ra.ra_api import KeyRejected, RaApi, RaError, UnknownUser
from emu_ra.storage import Account, AccountFile, GameLists, Hashes, Setting, SettingsFile, read_json, write_json
from emu_ra.updates import CheckFailed, Updates


class Plugin:
    def __init__(self) -> None:
        # Decky's own Python does not know where SteamOS keeps its certificates.
        ssl_context = ssl.create_default_context(cafile=certifi.where())
        # RA asks unofficial clients to say who they are. GitHub wants a name too.
        user_agent = f"{decky.DECKY_PLUGIN_NAME.replace(' ', '-')}/{decky.DECKY_PLUGIN_VERSION}"
        self._api = RaApi(ssl_context, user_agent)
        self._updates = Updates(decky.DECKY_PLUGIN_NAME, decky.DECKY_PLUGIN_VERSION, ssl_context, user_agent)
        self._account = AccountFile(Path(decky.DECKY_PLUGIN_SETTINGS_DIR) / "account.json")
        self._settings = SettingsFile(Path(decky.DECKY_PLUGIN_SETTINGS_DIR) / "settings.json")
        self._data = Path(decky.DECKY_PLUGIN_RUNTIME_DIR)
        self._scan = self._data / "scan.json"
        self._lists = GameLists(self._data / "game-lists", self._api)
        self._hashes = Hashes(self._data / "hashes.json", decky.DECKY_PLUGIN_VERSION)
        self._identifier = Identifier(self._account, self._lists, self._hashes)
        self._details = Details(
            self._data / "details", decky.DECKY_PLUGIN_VERSION, self._account, self._lists, self._api
        )

    async def get_username(self) -> str | None:
        account = self._account.load()
        return account.username if account else None

    async def sign_in(self, username: str, key: str) -> dict[str, str]:
        """Saves the account if RA accepts it. The key never goes back to the interface."""
        username, key = username.strip(), key.strip()
        try:
            name = await asyncio.to_thread(self._api.user_name, username, key)
        except KeyRejected:
            return {"error": "key-rejected"}
        except UnknownUser:
            return {"error": "unknown-user"}
        except RaError as error:
            decky.logger.warning("Could not check the account: %s", error)
            return {"error": "no-answer"}
        self._account.save(Account(name, key))
        return {"username": name}

    async def sign_out(self) -> None:
        self._account.delete()
        await asyncio.to_thread(self._details.forget)

    async def get_settings(self) -> dict[str, Setting]:
        """What the player chose to see."""
        return self._settings.load()

    async def save_settings(self, settings: dict[str, Setting]) -> None:
        self._settings.save(settings)

    async def identify(self, command: str) -> dict[str, Any]:
        return await asyncio.to_thread(self._identifier.identify, command)

    async def console(self, command: str) -> int | None:
        """Which console the game is for, by RA's number. Neither reads the game nor asks RA."""
        return console_of(command)

    async def is_waiting(self) -> bool:
        """Whether requests to RA are held back for now, which can take up to a minute."""
        return self._api.is_waiting

    async def saved_scan(self) -> Any:
        """The outcome of the last scan as the interface of this version gave it, or None."""
        saved = await asyncio.to_thread(read_json, self._scan)
        try:
            usable = saved["version"] == decky.DECKY_PLUGIN_VERSION
            return {"time": saved["time"], "games": saved["games"]} if usable else None
        except (KeyError, TypeError):
            return None

    async def save_scan(self, games: list[Any]) -> int:
        """Gives the time that is saved with it."""
        now = int(time.time())
        saved = {"version": decky.DECKY_PLUGIN_VERSION, "time": now, "games": games}
        await asyncio.to_thread(write_json, self._scan, saved)
        return now

    async def saved_data(self) -> dict[str, int]:
        """How much the plugin keeps, apart from the account."""

        def measure() -> dict[str, int]:
            lists = size = 0
            for file in self._data.rglob("*.json"):
                with suppress(FileNotFoundError):  # it may just have been replaced
                    size += file.stat().st_size
                    lists += file.parent.name == "game-lists"
            return {"hashes": len(self._hashes), "lists": lists, "bytes": size}

        return await asyncio.to_thread(measure)

    async def clear_saved_data(self) -> None:
        """Removes all of it. The account stays."""

        def clear() -> None:
            self._hashes.clear()
            self._lists.clear()
            self._details.forget()
            self._scan.unlink(missing_ok=True)

        await asyncio.to_thread(clear)

    async def saved_details(self, part: str, game_id: int) -> Any:
        """The last known details, however old, or None. Does not wait for RA."""
        return await asyncio.to_thread(self._details.saved, part, game_id)

    async def load_details(self, part: str, system_id: int, game_id: int) -> dict[str, Any]:
        """Recent details from RA: {"data": ...} or {"error": ...}."""
        return await self._ask(f"{part} of game {game_id}", self._details.load, part, system_id, game_id)

    async def load_player(self, system_id: int, game_id: int, username: str) -> dict[str, Any]:
        """What another player unlocked in a game: {"data": ...} or {"error": ...}."""
        return await self._ask(f"a player of game {game_id}", self._details.player, system_id, game_id, username)

    async def _ask(self, what: str, load: Callable[..., Any], *arguments: str | int) -> dict[str, Any]:
        try:
            return {"data": await asyncio.to_thread(load, *arguments)}
        except KeyRejected:
            return {"error": "key-rejected"}
        except RaError as error:
            decky.logger.warning("Could not load %s: %s", what, error)
            return {"error": "no-answer"}

    async def check_for_update(self, again: bool) -> dict[str, Any]:
        """The version that runs, and a newer one if there is one."""
        answer: dict[str, Any] = {"current": decky.DECKY_PLUGIN_VERSION, "update": None, "failed": False}
        try:
            answer["update"] = await asyncio.to_thread(self._updates.newer, again)
        except CheckFailed as error:
            decky.logger.warning("Could not look for an update: %s", error)
            answer["failed"] = True
        return answer

    async def log_warning(self, message: str) -> None:
        decky.logger.warning(message)
