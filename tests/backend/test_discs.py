import bz2
import lzma
import tempfile
import unittest
from collections.abc import Callable
from pathlib import Path
from random import Random
from typing import Any

from emu_ra import discs, images, unpack
from emu_ra.hashing import NotAGame
from emu_ra.identify import _DAMAGED, _hash_file
from emu_ra.unpack import HAS_ZSTD, UnsupportedFile

from . import fake_discs as fake

FILES = Path(__file__).parent / "files"  # README.md there says how they were made

# Every expected hash was produced by rcheevos, RetroAchievements' own library, from the same disc.
PSP_HASH = "9d947b0470f8e628750c98696f819b74"
GAMECUBE_HASH = "9a1c18f03e795391dbe152d72eaa0580"
WII_HASH = "1970a2385ad57e3bd773a4c25c12df1b"
PC_ENGINE_CD_HASH = "5781186196c968424487676fb99a5aac"


class DiscTest(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = Path(self.enterContext(tempfile.TemporaryDirectory()))

    def write(self, name: str, data: bytes) -> Path:
        path = self.folder / name
        path.parent.mkdir(exist_ok=True)
        path.write_bytes(data)
        return path

    def one_track(self, image: bytes, mode: int = 1) -> Path:
        self.write("game.bin", fake.raw(image, mode))
        track = [f"  TRACK 01 MODE{mode}/2352", "    INDEX 01 00:00:00"]
        return fake.cue(self.folder / "game.cue", ("game.bin", track))

    def after_music(self, image: bytes) -> Path:
        """The game is in the second track, after two seconds of silence."""
        self.write("music.bin", fake.music(9))
        self.write("game.bin", bytes(150 * 2352) + fake.raw(image, 1, 159))
        return fake.cue(
            self.folder / "game.cue",
            ("music.bin", ["  TRACK 01 AUDIO", "    INDEX 01 00:00:00"]),
            ("game.bin", ["  TRACK 02 MODE1/2352", "    INDEX 00 00:00:00", "    INDEX 01 00:02:00"]),
        )

    def second_session(self, track: bytes) -> Path:
        self.write("music.bin", fake.music(9))
        self.write("game.bin", track)
        return fake.cue(
            self.folder / "game.cue",
            ("music.bin", ["  TRACK 01 AUDIO", "    INDEX 01 00:00:00", "REM SESSION 02"]),
            ("game.bin", ["  TRACK 02 AUDIO", "    INDEX 01 00:00:00"]),
        )

    def hash(self, path: Path) -> list[tuple[str, str]]:
        return [(system.name, hash) for system, hash in _hash_file(path)]

    def test_matches_rcheevos_without_knowing_the_system(self) -> None:
        cases: list[tuple[str, Callable[[], Path], str]] = [
            ("PlayStation", lambda: self.one_track(fake.playstation(), 2), "784912fea4112198d22f2e18d5ed4a61"),
            ("PlayStation 2", lambda: self.write("a.iso", fake.playstation_2()), "4b9348375658c643f657960ffc854f90"),
            ("PSP", lambda: self.write("a.iso", fake.psp()), PSP_HASH),
            ("Dreamcast", lambda: self.one_track(fake.dreamcast()), "3ad2168ba15ade35bafbc929411227af"),
            (
                "Sega CD",
                lambda: self.one_track(fake.sega(b"SEGADISCSYSTEM  ")),
                "df54f77ea4b522940a33b7dab70627e4",
            ),
            ("Saturn", lambda: self.one_track(fake.sega(b"SEGA SEGASATURN ")), "b8e9b01c9bf6fed80b0c1ccd3e1f0d2d"),
            ("GameCube", lambda: self.write("a.iso", fake.gamecube()), GAMECUBE_HASH),
            ("Wii", lambda: self.write("a.iso", fake.wii()), WII_HASH),
            ("Wii", lambda: self.write("a.iso", fake.wii(encrypted=False)), "6409036d719d861e48d612b99906abdd"),
            ("Wii", lambda: self.write("a.wad", fake.wad()), "d57c71a7f9e2bfa268014db006e700ac"),
            ("PC Engine CD", lambda: self.after_music(fake.pc_engine_cd()), PC_ENGINE_CD_HASH),
            ("PC Engine CD", lambda: self.after_music(fake.games_express(159)), "58bded3e061473f1588c81430ab548a9"),
            ("PC-FX", lambda: self.after_music(fake.pc_fx()), "a2ef6ff523e71cbdc6a5c7245d17ca8d"),
            ("3DO", lambda: self.one_track(fake.three_do()), "0446750d992158e1fd293e5f04f95372"),
            ("Neo Geo CD", lambda: self.one_track(fake.neo_geo_cd()), "dd55ba0b5a61c4b5946d32bcd220aeac"),
            ("Atari Jaguar CD", lambda: self.second_session(fake.jaguar_cd()), "d3b57e02673269295d4887748bcdc112"),
        ]
        for system, make, expected in cases:
            with self.subTest(system):
                self.assertEqual(self.hash(make()), [(system, expected)])

    def test_dreamcast_game_with_its_program_in_the_last_track(self) -> None:
        self.write("1.bin", fake.iso({}))
        self.write("2.raw", fake.music(300))
        self.write("3.bin", fake.dreamcast(45000, {"1ST_READ.BIN": 45700}))
        self.write("4.bin", bytes(100 * fake.SECTOR) + fake.padded(fake.filling(6000)))
        lines = [
            "4",
            "1 0 4 2048 1.bin 0",
            "2 450 0 2352 2.raw 0",
            '3 45000 4 2048 "3.bin" 0',
            "4 45600 4 2048 4.bin 0",
        ]
        path = self.write("disc.gdi", "\r\n".join(lines).encode())
        self.assertEqual(self.hash(path), [("Dreamcast", "3ad2168ba15ade35bafbc929411227af")])

    def test_reads_every_kind_of_chd(self) -> None:
        cases = [("dvd", 0), ("dvd-plain", 0), ("dvd-zstd", 1), ("cd", 0), ("cd-zstd", 1)]
        for name, needs_zstd in cases:
            if HAS_ZSTD or not needs_zstd:
                with self.subTest(name):
                    self.assertEqual(self.hash(FILES / f"{name}.chd"), [("PSP", "1be9b314b52db93be8ad5ebb2fb382e8")])
        self.assertEqual(self.hash(FILES / "tracks.chd"), [("PC Engine CD", PC_ENGINE_CD_HASH)])

    def test_reads_compressed_images(self) -> None:
        seeds = {3: fake.filling(68, 5), 6: fake.filling(68, 6)}
        image = bytearray(fake.gamecube())
        image[4 * 0x8000 : 5 * 0x8000] = bytes(0x8000)
        for number, seed in seeds.items():
            middle = number * 0x8000 + 0x4000
            image[middle : middle + 0x4000] = fake.disc_filling(seed, 0x4000, 0x4000)
        disc = bytes(image)

        lzma1 = {"id": lzma.FILTER_LZMA1, "dict_size": 1 << 16, "lc": 3, "lp": 0, "pb": 2}
        lzma2 = {"id": lzma.FILTER_LZMA2, "dict_size": 1 << 16}

        def pack(filter: dict[str, Any]) -> Callable[[bytes], bytes]:
            return lambda data: lzma.compress(data, lzma.FORMAT_RAW, filters=[filter])

        cases = [
            ("cso", fake.cso(disc)),
            ("ciso", fake.ciso(disc)),
            ("gcz", fake.gcz(disc)),
            ("rvz plain", fake.rvz(disc, seeds, 0, bytes, b"")),
            ("rvz bzip2", fake.rvz(disc, seeds, 2, bz2.compress, b"")),
            ("rvz lzma", fake.rvz(disc, seeds, 3, pack(lzma1), b"\x5d\0\0\1\0")),
            ("rvz lzma2", fake.rvz(disc, seeds, 4, pack(lzma2), b"\x08")),
        ]
        if HAS_ZSTD:
            cases.append(("rvz zstd", fake.rvz(disc, seeds, 5, unpack.zstd.compress, b"")))
        for name, data in cases:
            with self.subTest(name), self.write("a.img", data).open("rb") as file:
                self.assertEqual(images.plain_image(file).read(), disc)

        self.assertEqual(self.hash(self.write("a.rvz", cases[3][1])), [("GameCube", GAMECUBE_HASH)])
        self.assertEqual(self.hash(self.write("a.cso", fake.cso(fake.psp()))), [("PSP", PSP_HASH)])

    def test_reads_a_wii_disc_in_every_container(self) -> None:
        disc = fake.wii()
        for name, data in {"wbfs": fake.wbfs(disc), "gcz": fake.gcz(disc), "ciso": fake.ciso(disc)}.items():
            with self.subTest(name):
                self.assertEqual(self.hash(self.write(f"a.{name}", data)), [("Wii", WII_HASH)])

    def test_says_what_it_cannot_read(self) -> None:
        cases = {
            "doom.wad": b"IWAD" + fake.filling(5000),
            "split.wbfs": fake.wbfs(fake.wii())[: 2 << 18],
        }
        for name, data in cases.items():
            with self.subTest(name), self.assertRaises(UnsupportedFile):
                self.hash(self.write(name, data))

    def test_the_folder_decides_what_a_bin_is(self) -> None:
        image = fake.raw(fake.playstation(), 2)
        self.assertEqual(self.hash(self.write("psx/a.bin", image))[0][0], "PlayStation")
        self.assertEqual(self.hash(self.write("genesis/a.bin", image))[0][0], "Mega Drive")
        self.assertEqual(self.hash(self.write("other/a.bin", image)), [])

    def test_a_disc_of_no_supported_system(self) -> None:
        with self.assertRaises(UnsupportedFile):
            self.hash(self.write("other/a.iso", fake.iso({"README.TXT": b"hello"})))
        with self.assertRaises(NotAGame):
            self.hash(self.write("ps2/a.iso", fake.iso({"README.TXT": b"hello"})))

    def test_playlist(self) -> None:
        path = self.write("game.m3u", b"#EXTM3U\r\n\r\nDisc 1.cue\r\nDisc 2.cue\r\n")
        self.assertEqual(discs.first_in_playlist(path), self.folder / "Disc 1.cue")
        with self.assertRaises(NotAGame):
            discs.first_in_playlist(self.write("empty.m3u", b"\n# nothing\n"))

    def test_only_fails_in_known_ways_on_damaged_files(self) -> None:
        random = Random(1)
        whole = [
            *((".chd", (FILES / f"{name}.chd").read_bytes()) for name in ("dvd", "cd", "tracks")),
            (".iso", fake.psp()),
            (".iso", fake.playstation_2()),
            (".cso", fake.cso(fake.psp())),
            (".gcz", fake.gcz(fake.gamecube())),
            (".rvz", fake.rvz(fake.gamecube(), {}, 2, bz2.compress, b"")),
            (".wbfs", fake.wbfs(fake.wii())),
            (".wad", fake.wad()),
        ]
        for kind, data in whole:
            for _ in range(60):
                damaged = bytearray(data)
                damaged[random.randrange(random.choice((200, len(data))))] = random.randrange(256)
                if random.random() < 0.2:
                    del damaged[random.randrange(len(damaged)) :]
                path = self.write(f"a{kind}", bytes(damaged))
                try:
                    _hash_file(path)
                except (UnsupportedFile, *_DAMAGED):
                    pass
