import shlex
import tempfile
import time
import zipfile
from pathlib import Path
from random import Random
from threading import Timer
from typing import Any
from unittest.mock import patch

from emu_ra.identify import Identifier
from emu_ra.ra_api import RaApi
from emu_ra.roms import open_rom
from emu_ra.storage import Account, AccountFile, GameLists, Hashes
from hypothesis import HealthCheck, given, settings
from hypothesis import strategies as st

from .fake_ra import KEY, FakeRa
from .test_hashing import BODY, BODY_HASH

ARCADE_HASH = "a7946d9b269b67f7a6b1148d3f5d8155"  # of a file called sf2, from rcheevos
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
            ("unreadable", "missing", self.write("psx/game.m3u", b"gone.cue"), {}),
            ("unreadable", "unsupported", self.write("wiiu/game.wua", b"x"), {}),
            ("unreadable", "unsupported", self.write("ps3/disc.iso", b"x"), {}),
            ("unreadable", "unsupported", self.write("psx/game.pbp", b"x"), {}),
            ("unreadable", "damaged", self.write("psx/disc.iso", b"x"), {}),
            ("unreadable", "damaged", self.write("psx/disc.chd", b"x"), {}),
            ("unreadable", "damaged", self.write("wii/disc.wbfs", b"x"), {}),
            ("unreadable", "damaged", self.write("nes/broken.7z", b"7z nonsense"), {}),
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

    def test_an_arcade_game_goes_by_its_name(self) -> None:
        self.games = [ra_game(hashes=(ARCADE_HASH,))]
        for name in ("sf2.zip", "sf2.7z"):
            self.assertEqual(self.identify(self.write(f"arcade/{name}", b"never opened"))["game"]["system"], "Arcade")

    def test_a_playlist_stands_for_its_first_disc(self) -> None:
        self.write("nes/game.m3u", b"game.nes\nother.nes")
        result = self.identify(self.folder / "nes/game.m3u")
        self.assertEqual((result["state"], result["file"]), ("matched", "game.m3u"))

    def test_calls_a_damaged_zip_unreadable(self) -> None:
        random = Random(1)
        kinds = [zipfile.ZIP_STORED, zipfile.ZIP_DEFLATED, zipfile.ZIP_BZIP2, zipfile.ZIP_LZMA]
        kinds += [zipfile.ZIP_ZSTANDARD] if hasattr(zipfile, "ZIP_ZSTANDARD") else []
        for kind in kinds:
            path = self.folder / "nes" / "game.zip"
            with zipfile.ZipFile(path, "w", kind) as archive:
                archive.write(self.rom, "game.nes")
            whole = path.read_bytes()
            for _ in range(150):
                damaged = bytearray(whole)
                damaged[random.randrange(len(damaged))] = random.randrange(256)
                path.write_bytes(damaged)
                self.hashes.clear()
                with self.subTest(kind=kind, damaged=bytes(damaged)):
                    self.assertIn(self.identify(path)["state"], ("matched", "unknown-hash", "unreadable"))

    @settings(suppress_health_check=[HealthCheck.differing_executors], deadline=None)
    @given(st.text())
    def test_answers_for_any_file_name(self, name: str) -> None:
        for folder in ("/gone", str(self.folder)):
            command = f"emu {shlex.quote(f'{folder}/{name}.nes')}"
            self.assertIn(self.identifier.identify(command)["state"], ("unreadable", "not-a-rom"))

    def test_answers_when_the_path_cannot_be_used(self) -> None:
        self.assertEqual(self.identify(self.folder / f"{'a' * 999}.nes")["reason"], "damaged")
        # As if the folder may not be read. Changing its permissions would not stop a test that runs as root.
        with patch.object(Path, "stat", side_effect=PermissionError):
            self.assertEqual(self.identify()["reason"], "damaged")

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

    def test_forgets_hashes_while_a_game_is_being_checked(self) -> None:
        for _ in range(20):
            self.hashes._files = {str(number): (1, 1, [(7, BODY_HASH)]) for number in range(3000)}
            clear = Timer(0.001, self.hashes.clear)
            clear.start()
            self.assertEqual(self.identify()["state"], "matched")
            clear.join()

    def test_works_when_the_list_cannot_be_saved(self) -> None:
        self.write("lists", b"a file where the folder should be")
        self.assertEqual(self.identify()["state"], "matched")
