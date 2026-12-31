import logging
import stat
import sys
import tempfile
from io import StringIO
from pathlib import Path
from types import ModuleType
from typing import Any
from unittest import IsolatedAsyncioTestCase

from emu_ra import ra_api

from .fake_ra import KEY, FakeRa


class AccountTest(FakeRa, IsolatedAsyncioTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.log = StringIO()
        logger = logging.Logger("plugin")
        logger.addHandler(logging.StreamHandler(self.log))
        # Decky provides these two when it runs the plugin.
        decky: Any = ModuleType("decky")
        decky.DECKY_PLUGIN_SETTINGS_DIR = decky.DECKY_PLUGIN_RUNTIME_DIR = str(self.folder)
        decky.DECKY_PLUGIN_NAME, decky.DECKY_PLUGIN_VERSION = "Emu-RetroAchievements", "1.2.3"
        decky.logger = logger
        certifi: Any = ModuleType("certifi")
        certifi.where = lambda: None
        for module in (decky, certifi):
            sys.modules[module.__name__] = module
            self.addCleanup(sys.modules.pop, module.__name__)
        sys.modules.pop("main", None)
        from main import Plugin

        self.plugin = Plugin()

    async def test_signs_in_and_out(self) -> None:
        self.assertIsNone(await self.plugin.get_username())
        self.assertEqual(await self.plugin.sign_in(" player ", f" {KEY}\n"), {"username": "Player"})
        self.assertEqual(await self.plugin.get_username(), "Player")
        self.assertEqual(self.user_agent, "Emu-RetroAchievements/1.2.3")

        saved = self.folder / "account.json"
        self.assertEqual(stat.S_IMODE(saved.stat().st_mode), 0o600)

        await self.plugin.sign_out()
        self.assertIsNone(await self.plugin.get_username())
        self.assertFalse(saved.exists())

    async def test_failed_sign_in_keeps_the_saved_account(self) -> None:
        await self.plugin.sign_in("player", KEY)
        self.assertEqual(await self.plugin.sign_in("player", "wrong"), {"error": "key-rejected"})
        self.assertEqual(await self.plugin.sign_in("nobody", KEY), {"error": "unknown-user"})
        self.status = 500
        self.assertEqual(await self.plugin.sign_in("player", KEY), {"error": "no-answer"})
        self.assertEqual(await self.plugin.get_username(), "Player")

    async def test_the_key_is_never_logged_or_put_in_an_error(self) -> None:
        self.status = 500
        await self.plugin.sign_in("player", KEY)
        self.assertIn("HTTP 500", self.log.getvalue())
        ra_api.BASE_URL = "http://127.0.0.1:1/"  # nothing listens here; setUp's patch puts it back
        await self.plugin.sign_in("player", KEY)
        with self.assertRaises(ra_api.RaError) as caught:
            self.plugin._api.user_name("player", KEY)
        self.assertIsNone(caught.exception.__cause__)
        self.assertNotIn(KEY, self.log.getvalue() + repr(caught.exception))
