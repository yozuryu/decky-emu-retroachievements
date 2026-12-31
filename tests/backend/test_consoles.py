import re
import unittest
from pathlib import Path

from emu_ra.consoles import EXTENSIONS, OTHER_SYSTEMS, console_of
from emu_ra.systems import ROM_EXTENSIONS, SYSTEMS


class ConsoleTest(unittest.TestCase):
    def test_goes_by_the_launch_command(self) -> None:
        cases = {
            '"/roms/emu.sh" "/home/deck/Emulation/roms/ps2/A Game.iso"': 21,
            '"/usr/bin/emu" "/roms/gc/Nintendo/A Game/A Game.rvz"': 16,
            '"/usr/bin/emu" "/roms/GBA/A Game.zip"': 5,
            '"/usr/bin/emu" "/downloads/A Game.nds"': 18,
            '"/usr/bin/emu" "/downloads/A Game.xci"': -1,
            '"/usr/bin/emu" "/roms/n3ds/A Game.cci"': 62,
            '"/usr/bin/emu" "/roms/ps3/A Game.ps3/PS3_GAME/USRDIR/EBOOT.BIN"': 82,
            '"/usr/bin/emu" --no-gui "/roms/ps3/A Game.ps3"': 82,
            '"/usr/bin/emu" -g "/roms/wiiu/A Game/code/game.rpx"': 20,
        }
        for command, console in cases.items():
            with self.subTest(command):
                self.assertEqual(console_of(command), console)

    def test_does_not_guess(self) -> None:
        for command in (
            "",
            '"/usr/bin/firefox" https://a.b/ps2/c.html',
            '"/downloads/roms/ps2/game.exe"',
            '"/usr/bin/emu" "/downloads/A Game.iso"',  # a disc of any console
            '"/usr/bin/emu" --config "/etc/ps2/settings.ini"',
            '"/usr/bin/emu" "/roms"',
            '"/usr/bin/emu" "/roms/homebrew/ps2.html"',
        ):
            with self.subTest(command):
                self.assertIsNone(console_of(command))

    def test_each_folder_and_extension_is_for_one_console(self) -> None:
        for kind in ("folders", "extensions"):
            names = [name for system in (*SYSTEMS, *OTHER_SYSTEMS) for name in getattr(system, kind)]
            self.assertEqual(len(names), len(set(names)))
        self.assertLessEqual(set(EXTENSIONS), ROM_EXTENSIONS)

    def test_the_interface_knows_every_console(self) -> None:
        table = (Path(__file__).parents[2] / "src/consoles.ts").read_text(encoding="utf-8")
        known = {int(id) for id in re.findall(r"^  \[?(-?\d+)\]?: \[", table, re.MULTILINE)}
        self.assertEqual(known, {system.id for system in (*SYSTEMS, *OTHER_SYSTEMS)})
