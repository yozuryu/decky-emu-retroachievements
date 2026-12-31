import shlex
import tempfile
import unittest
import zipfile
from pathlib import Path, PurePath

from emu_ra.roms import UnsupportedFile, find_rom, open_rom, split_command
from emu_ra.systems import SYSTEMS, candidates
from hypothesis import given
from hypothesis import strategies as st

PLAIN = st.text(alphabet="ab/.- \t\n\u3000")
ESCAPED = st.lists(st.sampled_from(["a", " ", "'", '\\"', "\\\\", "\\a"])).map("".join)
COMMANDS = st.lists(
    st.one_of(
        PLAIN,
        ESCAPED.map(lambda text: f'"{text}"'),
        PLAIN.map(lambda text: f"'{text}'"),
        st.text(alphabet="ab \"'\\", max_size=5),  # its quotes may never be closed
    )
).map("".join)


class SplitCommandTest(unittest.TestCase):
    """Decky's Python has no `shlex`, but the one that runs the tests does."""

    @given(COMMANDS)
    def test_splits_like_a_shell(self, command: str) -> None:
        try:
            expected = shlex.split(command)
        except ValueError:  # a quote is never closed
            return
        self.assertEqual(split_command(command), expected)

    @given(st.lists(st.text(min_size=1)))
    def test_gives_back_quoted_words(self, words: list[str]) -> None:
        self.assertEqual(split_command(shlex.join(words)), words)


class FindRomTest(unittest.TestCase):
    def test_finds_the_rom_in_a_launch_command(self) -> None:
        cases = [
            (
                '"/home/deck/retroarch.sh" -L /cores/snes9x_libretro.so "/roms/snes/A Game (USA).sfc"',
                "/roms/snes/A Game (USA).sfc",
            ),
            ('"/usr/bin/flatpak" run org.libretro.RetroArch "/roms/nes/Link\'s Game.nes"', "/roms/nes/Link's Game.nes"),
            ("/usr/bin/emu '/roms/gb/A Game.gb' --fullscreen", "/roms/gb/A Game.gb"),
            (r"/usr/bin/emu /roms/gb/A\ Game.gb", "/roms/gb/A Game.gb"),
            ('/usr/bin/emu --rom="/roms/gba/A Game.gba"', "/roms/gba/A Game.gba"),
            ('A=1 "/usr/bin/emu" --config /etc/first.bin /roms/n64/Second.Z64', "/roms/n64/Second.Z64"),
        ]
        for command, rom in cases:
            with self.subTest(command):
                self.assertEqual(find_rom(command), Path(rom))

    def test_ignores_commands_without_a_rom(self) -> None:
        for command in (
            "",
            '"/System/Applications/Calculator.app"',
            "/usr/bin/firefox https://a.b/c.html",
            '/x "',
            "/a/b.nes",
        ):
            with self.subTest(command):
                self.assertIsNone(find_rom(command))

    def test_prefers_a_file_that_exists(self) -> None:
        with tempfile.TemporaryDirectory() as folder:
            rom = Path(folder, "real.nes")
            rom.touch()
            self.assertEqual(find_rom(f'/emu "{rom}" --save /gone/other.bin'), rom)


class CandidatesTest(unittest.TestCase):
    def test_uses_the_folder_and_the_extension(self) -> None:
        cases = [
            ("/roms/snes", "sfc", ["SNES"]),
            ("/downloads", "sfc", ["SNES"]),
            ("/roms/Genesis/Hacks", "bin", ["Mega Drive"]),
            ("/roms/sega32x", "md", ["32X", "Mega Drive"]),
            ("/roms/gb", "gb", ["Game Boy", "Game Boy Color"]),
            ("/roms/gbc", "gbc", ["Game Boy Color", "Game Boy"]),
            ("/roms/psx", "bin", []),
            ("/roms/genesis", "iso", []),
        ]
        for folder, extension, expected in cases:
            with self.subTest(folder=folder, extension=extension):
                self.assertEqual([system.name for system in candidates(PurePath(folder), extension)], expected)

    def test_no_two_systems_claim_the_same_thing(self) -> None:
        for claims in (
            [s.id for s in SYSTEMS],
            [folder for s in SYSTEMS for folder in s.folders],
            [extension for s in SYSTEMS for extension in s.extensions],
        ):
            self.assertEqual(len(claims), len(set(claims)))


class OpenRomTest(unittest.TestCase):
    def zip(self, **files: bytes) -> Path:
        folder = tempfile.TemporaryDirectory()
        self.addCleanup(folder.cleanup)
        path = Path(folder.name, "game.ZIP")
        with zipfile.ZipFile(path, "w") as archive:
            for name, data in files.items():
                archive.writestr(name.replace("__", "."), data)
        return path

    def test_reads_the_game_inside_a_zip(self) -> None:
        with open_rom(self.zip(readme__txt=b"x" * 99, game__SFC=b"game", patch__bin=b"p")) as (file, extension):
            self.assertEqual((file.read(), extension), (b"game", "sfc"))

    def test_refuses_a_zip_without_a_game(self) -> None:
        with self.assertRaises(UnsupportedFile), open_rom(self.zip(disc__iso=b"x")):
            pass
