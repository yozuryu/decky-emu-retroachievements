"""Finds the ROM a shortcut launches, and reads it."""

import re
import zipfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import BinaryIO

from .systems import CARTRIDGE_EXTENSIONS, UNSUPPORTED_EXTENSIONS, extension

ROM_EXTENSIONS = CARTRIDGE_EXTENSIONS | UNSUPPORTED_EXTENSIONS | {"zip"}

# `shlex` would do this, but the Python inside Decky Loader does not include it.
_WORD = re.compile(r"""(?:\\.|[^\s"'\\]|"[^"]*"|'[^']*')+""")
_PIECE = re.compile(r"""\\(.)|"([^"]*)"|'([^']*)'""")


class UnsupportedFile(Exception):
    """The file is of a kind this plugin cannot identify."""


def split_command(command: str) -> list[str]:
    return [_PIECE.sub(lambda m: next(g for g in m.groups() if g is not None), w) for w in _WORD.findall(command)]


def find_rom(command: str) -> Path | None:
    """The ROM named in a launch command. Prefers a file that exists; the first word is the program."""
    named = []
    for word in split_command(command)[1:]:
        if word.startswith("-") and "=" in word:
            word = word.split("=", 1)[1]
        if "/" in word and extension(word) in ROM_EXTENSIONS:
            named.append(Path(word))
    named.reverse()  # emulators take the game last, after options such as config files
    return next((path for path in named if path.is_file()), named[0] if named else None)


@contextmanager
def open_rom(path: Path) -> Iterator[tuple[BinaryIO, str]]:
    """Opens a ROM, looking inside a zip. Gives the file and its extension."""
    if extension(path.name) != "zip":
        with path.open("rb") as file:
            yield file, extension(path.name)
        return

    with zipfile.ZipFile(path) as archive:
        games = [
            entry
            for entry in archive.infolist()
            if extension(entry.filename) in CARTRIDGE_EXTENSIONS and not entry.filename.startswith("__MACOSX/")
        ]
        if not games:
            raise UnsupportedFile
        game = max(games, key=lambda entry: entry.file_size)
        with archive.open(game) as file:
            yield file, extension(game.filename)
