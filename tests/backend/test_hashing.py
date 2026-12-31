import struct
import unittest
from io import BytesIO

from emu_ra import hashing
from emu_ra.hashing import NotAGame

BODY = bytes(range(256)) * 64
N64 = b"\x80\x37\x12\x40" + BODY
SUPERCARD = b"\x2e\0\0\xea".ljust(0xB0, b"\0") + b"\x44\x46\x96".ljust(512 - 0xB0, b"\0")

# Every expected hash was produced by rcheevos, RetroAchievements' own library, from the same bytes.
BODY_HASH = "3df67097cee5e4cea36e0f941c134ffc"
N64_HASH = "bdf4f5aa60667c96ff733f0c452ef729"
DS_HASH = "44632ea642f9d30d26f1f48ff1b5869c"


def swap(data: bytes, word: int) -> bytes:
    return b"".join(data[i : i + word][::-1] for i in range(0, len(data), word))


def ds_game() -> bytes:
    header = bytearray(b"HOMEBREW".ljust(512, b"\0"))
    for offset, value in ((0x20, 512), (0x2C, 300), (0x30, 900), (0x3C, 200), (0x68, 1200)):
        struct.pack_into("<I", header, offset, value)
    return bytes(header) + BODY[:1300]  # the icon is cut short, as in some homebrew


class HashingTest(unittest.TestCase):
    def test_matches_rcheevos(self) -> None:
        cases = [
            ("whole file", hashing.whole_file, BODY, BODY_HASH),
            ("NES", hashing.nes, b"NES\x1a" + bytes(12) + BODY, BODY_HASH),
            ("NES without header", hashing.nes, BODY, BODY_HASH),
            ("Famicom disk", hashing.nes, b"FDS\x1a" + bytes(12) + BODY, BODY_HASH),
            ("SNES", hashing.snes, bytes(512) + BODY, BODY_HASH),
            ("SNES without header", hashing.snes, BODY, BODY_HASH),
            ("PC Engine", hashing.pc_engine, bytes(512) + BODY, BODY_HASH),
            ("Atari 7800", hashing.atari_7800, b"\1ATARI7800" + bytes(118) + BODY, BODY_HASH),
            ("Lynx", hashing.lynx, b"LYNX" + bytes(60) + BODY, BODY_HASH),
            ("N64 z64", hashing.nintendo_64, N64, N64_HASH),
            ("N64 v64", hashing.nintendo_64, swap(N64, 2), N64_HASH),
            ("N64 n64", hashing.nintendo_64, swap(N64, 4), N64_HASH),
            ("DS", hashing.nintendo_ds, ds_game(), DS_HASH),
            ("DS with SuperCard header", hashing.nintendo_ds, SUPERCARD + ds_game(), DS_HASH),
            ("Neo Geo", hashing.neo_geo, b"NEO\x01".ljust(4096, b"\xff") + BODY, BODY_HASH),
            ("Arduboy", hashing.arduboy, b":10\r\n:20", "31ae35ee6169ec0495117a308e8ebafa"),
        ]
        for name, rule, data, expected in cases:
            with self.subTest(name):
                self.assertEqual(rule(BytesIO(data)), expected)

    def test_refuses_files_that_are_not_games(self) -> None:
        cases = [
            ("empty N64", hashing.nintendo_64, b""),
            ("text as N64", hashing.nintendo_64, b"hello"),
            ("N64 cut short", hashing.nintendo_64, swap(N64, 4)[:-1]),
            ("Neo Geo without a game", hashing.neo_geo, b"NEO\x01".ljust(4096, b"\xff")),
            ("text as Neo Geo", hashing.neo_geo, b"hello" * 999),
            ("DS without a full header", hashing.nintendo_ds, bytes(100)),
            ("DS with impossible sizes", hashing.nintendo_ds, b"\xff" * 1024),
            ("DS cut short", hashing.nintendo_ds, ds_game()[:1000]),
        ]
        for name, rule, data in cases:
            with self.subTest(name), self.assertRaises(NotAGame):
                rule(BytesIO(data))
