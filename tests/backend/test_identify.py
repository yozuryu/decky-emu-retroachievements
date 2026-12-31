import tempfile
import time
import zipfile
from pathlib import Path
from typing import Any
from unittest.mock import patch

from emu_ra.identify import Identifier
from emu_ra.ra_api import RaApi
from emu_ra.roms import open_rom
from emu_ra.storage import Account, AccountFile, GameLists, Hashes

from .fake_ra import KEY, FakeRa
from .test_hashing import BODY, BODY_HASH

DAY = 24 * 60 * 60


def ra_game(achievements: int = 5, hashes: tuple[str, ...] = (BODY_HASH.upper(),)) -> dict[str, Any]:
    return {"ID": 7, "Title": "Homebrew", "NumAchievements": achievements, "Points": 50, "Hashes": list(hashes)}


class IdentifyTest(FakeRa):
    def setUp(self) -> None:
        super().setUp()
        self.games = [ra_game()]
        self.version = "1.0"
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))
        self.account = AccountFile(self.folder / "account.json")
        self.account.save(Account("Player", KEY))
        self.rom = self.write("nes/game.nes", b"NES\x1a" + bytes(12) + BODY)
        self.restart()

    def restart(self) -> None:
        self.lists = GameLists(self.folder / "lists", RaApi(None, "Test/1.0"))
        self.hashes = Hashes(self.folder / "hashes.json", self.version)
        self.identifier = Identifier(self.account, self.lists, self.hashes)

    def write(self, name: str, data: bytes) -> Path:
        path = self.folder / name
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(data)
        return path

    def identify(self, rom: Path | None = None) -> dict[str, Any]:
        return self.identifier.identify(f'/usr/bin/emu "{rom or self.rom}"')

    def test_matched(self) -> None:
        self.assertEqual(
            self.identify(),
            {
                "state": "matched",
                "file": "game.nes",
                "game": {"id": 7, "title": "Homebrew", "system": "NES", "systemId": 7, "achievements": 5, "points": 50},
            },
        )

    def test_other_states(self) -> None:
        broken_zip = self.write("nes/broken.zip", b"PK nonsense")
        cases = [
            ("no-set", None, self.rom, {"games": [ra_game(achievements=0)]}),
            ("unknown-hash", None, self.rom, {"games": [ra_game(hashes=("0" * 32,))]}),
            ("unreadable", "missing", self.folder / "gone.nes", {}),
            ("unreadable", "unsupported", self.write("psx/disc.iso", b"x"), {}),
            ("unreadable", "unsupported", self.write("psx/disc.bin", b"x"), {}),
            ("unreadable", "damaged", self.write("n64/text.z64", b"hello"), {}),
            ("unreadable", "damaged", broken_zip, {}),
            ("unavailable", "no-answer", self.rom, {"status": 500}),
            ("unavailable", "no-answer", self.rom, {"games": "not json"}),
            ("unavailable", "no-answer", self.rom, {"games": [{"ID": 7}]}),
            ("unavailable", "no-answer", self.rom, {"games": {"Success": False}}),
        ]
        for number, (state, reason, rom, server) in enumerate(cases):
            with self.subTest(state=state, reason=reason, server=server), patch.dict(vars(self), server):
                lists = GameLists(self.folder / f"lists{number}", RaApi(None, "Test/1.0"))
                self.identifier = Identifier(self.account, lists, Hashes(self.folder / "hashes.json", self.version))
                result = self.identify(rom)
                self.assertEqual((result["state"], result.get("reason")), (state, reason))

    def test_not_a_rom_whether_or_not_signed_in(self) -> None:
        self.assertEqual(self.identifier.identify("/usr/bin/firefox"), {"state": "not-a-rom"})
        self.account.delete()
        self.assertEqual(self.identifier.identify("/usr/bin/firefox"), {"state": "not-a-rom"})
        self.assertEqual(self.identify()["state"], "signed-out")
        self.assertEqual(self.requests, [])

    def test_rejected_key(self) -> None:
        self.account.save(Account("Player", "old-key"))
        self.assertEqual(self.identify()["reason"], "key-rejected")

    def test_reads_a_zipped_rom(self) -> None:
        path = self.folder / "nes" / "game.zip"
        with zipfile.ZipFile(path, "w", zipfile.ZIP_DEFLATED) as archive:
            archive.write(self.rom, "game.nes")
        self.assertEqual(self.identify(path)["state"], "matched")

    def test_a_game_boy_game_listed_under_game_boy_color(self) -> None:
        rom = self.write("gb/game.gb", BODY)
        real = RaApi.games
        with patch.object(RaApi, "games", lambda api, system, key: real(api, system, key) if system == 6 else []):
            self.assertEqual(self.identify(rom)["game"]["system"], "Game Boy Color")

    def test_downloads_a_list_once_a_week(self) -> None:
        self.identify()
        self.identify()
        self.restart()
        self.assertEqual(self.identify()["state"], "matched")
        self.assertEqual(len(self.requests), 1)

        with patch.object(time, "time", return_value=time.time() + 8 * DAY):
            self.identify()
            self.assertEqual(len(self.requests), 2)

    def test_keeps_using_an_old_list_when_ra_does_not_answer(self) -> None:
        self.identify()
        self.status = 503
        with patch.object(time, "time", return_value=time.time() + 30 * DAY):
            self.assertEqual(self.identify()["state"], "matched")

    def test_replaces_a_damaged_list(self) -> None:
        self.write("lists/7.json", b'{"games": [')
        self.assertEqual(self.identify()["state"], "matched")

    def test_notices_a_replaced_rom(self) -> None:
        self.identify()
        self.rom.write_bytes(b"something else")
        self.assertEqual(self.identify()["state"], "unknown-hash")

    def test_reads_a_rom_once_per_version_of_the_plugin(self) -> None:
        with patch("emu_ra.identify.open_rom", wraps=open_rom) as opened:
            for version, times in [("1.0", 1), ("1.0", 1), ("1.1", 2)]:
                self.version = version
                self.restart()
                self.assertEqual(self.identify()["state"], "matched")
                self.assertEqual(opened.call_count, times)

    def test_survives_damaged_hashes(self) -> None:
        for damaged in (b"[]", b'{"version": "1.0", "files": {"a": [1]}}', b"{"):
            self.write("hashes.json", damaged)
            self.restart()
            self.assertEqual(self.identify()["state"], "matched")

    def test_forgets_hashes_and_lists(self) -> None:
        self.identify()
        self.assertEqual(len(self.hashes), 1)
        self.hashes.clear()
        self.lists.clear()
        self.assertEqual(len(self.hashes), 0)
        self.assertFalse((self.folder / "hashes.json").exists() or (self.folder / "lists").exists())
        self.assertEqual(self.identify()["state"], "matched")
        self.assertEqual(len(self.requests), 2)

    def test_works_when_the_list_cannot_be_saved(self) -> None:
        self.write("lists", b"a file where the folder should be")
        self.assertEqual(self.identify()["state"], "matched")
