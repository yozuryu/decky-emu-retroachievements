import asyncio
import ssl
from pathlib import Path
from typing import Any

import certifi
import decky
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
        self._identifier = Identifier(
            self._account, GameLists(Path(decky.DECKY_PLUGIN_RUNTIME_DIR) / "game-lists", self._api)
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

    async def identify(self, command: str) -> dict[str, Any]:
        return await asyncio.to_thread(self._identifier.identify, command)

    async def log_warning(self, message: str) -> None:
        decky.logger.warning(message)
