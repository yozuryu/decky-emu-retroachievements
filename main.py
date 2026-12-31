import asyncio
import ssl
from collections.abc import Callable
from pathlib import Path
from typing import Any

import certifi
import decky
from emu_ra.details import Details
from emu_ra.identify import Identifier
from emu_ra.ra_api import KeyRejected, RaApi, RaError, UnknownUser
from emu_ra.storage import Account, AccountFile, GameLists


class Plugin:
    def __init__(self) -> None:
        self._api = RaApi(
            # Decky's own Python does not know where SteamOS keeps its certificates.
            ssl.create_default_context(cafile=certifi.where()),
            # RA asks unofficial clients to say who they are.
            f"{decky.DECKY_PLUGIN_NAME}/{decky.DECKY_PLUGIN_VERSION}",
        )
        self._account = AccountFile(Path(decky.DECKY_PLUGIN_SETTINGS_DIR) / "account.json")
        data = Path(decky.DECKY_PLUGIN_RUNTIME_DIR)
        lists = GameLists(data / "game-lists", self._api)
        self._identifier = Identifier(self._account, lists)
        self._details = Details(data / "details", self._account, lists, self._api)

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

    async def identify(self, command: str) -> dict[str, Any]:
        return await asyncio.to_thread(self._identifier.identify, command)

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

    async def log_warning(self, message: str) -> None:
        decky.logger.warning(message)
