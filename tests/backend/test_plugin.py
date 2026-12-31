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


class PluginTest(FakeRa, IsolatedAsyncioTestCase):
    def setUp(self) -> None:
        super().setUp()
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.log = StringIO()
        logger = logging.Logger("plugin")
        logger.addHandler(logging.StreamHandler(self.log))
        # Decky provides these two when it runs the plugin.
        decky: Any = ModuleType("decky")
        decky.DECKY_PLUGIN_SETTINGS_DIR = str(self.folder)
        decky.DECKY_PLUGIN_RUNTIME_DIR = str(self.folder / "data")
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

    async def test_keeps_a_scan_and_clears_everything_but_the_account(self) -> None:
        self.assertIsNone(await self.plugin.saved_scan())
        self.assertEqual(await self.plugin.saved_data(), {"hashes": 0, "lists": 0, "bytes": 0})

        await self.plugin.sign_in("player", KEY)
        rom = self.folder / "nes" / "game.nes"
        rom.parent.mkdir()
        rom.write_bytes(b"a game")
        self.assertEqual((await self.plugin.identify(f'emu "{rom}"'))["state"], "unknown-hash")
        games = [{"appId": 1, "name": "Game", "status": {"state": "not-a-rom"}}]
        time = await self.plugin.save_scan(games)
        self.assertEqual(await self.plugin.saved_scan(), {"time": time, "games": games})
        saved = await self.plugin.saved_data()
        self.assertEqual((saved["hashes"], saved["lists"]), (1, 1))
        self.assertGreater(saved["bytes"], 0)

        await self.plugin.clear_saved_data()
        self.assertIsNone(await self.plugin.saved_scan())
        self.assertEqual(await self.plugin.saved_data(), {"hashes": 0, "lists": 0, "bytes": 0})
        self.assertEqual(await self.plugin.get_username(), "Player")

    async def test_says_why_details_are_missing(self) -> None:
        self.assertEqual(await self.plugin.load_details("times", 7, 1), {"error": "no-answer"})
        self.assertIn("Could not load times of game 1", self.log.getvalue())

        await self.plugin.sign_in("player", KEY)
        self.answers["API_GetGameProgression.php"] = {
            "MedianTimeToBeatHardcore": 60,
            "MedianTimeToBeat": 50,
            "MedianTimeToMaster": 0,
            "MedianTimeToComplete": 90,
        }
        times = {"beat": 60, "master": 90}
        self.assertEqual(await self.plugin.load_details("times", 7, 1), {"data": times})
        self.assertEqual(await self.plugin.saved_details("times", 1), times)
        self.assertEqual(await self.plugin.load_player(7, 1, "Friend"), {"error": "no-answer"})

    async def test_only_reads_details_it_knows(self) -> None:
        await self.plugin.sign_in("player", KEY)
        with self.assertRaises(ValueError):
            await self.plugin.saved_details("../../account", 1)
