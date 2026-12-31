"""Finds the ROM a shortcut launches, and reads it."""

import os.path
import re
import zipfile
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import IO, TypeVar

from .sevenzip import SevenZip
from .systems import CARTRIDGE_EXTENSIONS, ROM_EXTENSIONS, extension
from .unpack import UnsupportedFile

_File = TypeVar("_File")

# `shlex` would do this, but the Python inside Decky Loader does not include it.
_WORD = re.compile(r"""(?:\\.|[^ \t\r\n"'\\]|"(?:\\.|[^"\\])*"|'[^']*')+""", re.DOTALL)
_PIECE = re.compile(r"""\\(.)|"((?:\\.|[^"\\])*)"|'([^']*)'""", re.DOTALL)
_ESCAPED_IN_QUOTES = re.compile(r"""\\(["\\])""")


def split_command(command: str) -> list[str]:
    return [_PIECE.sub(_unquote, word) for word in _WORD.findall(command)]


def _unquote(piece: re.Match[str]) -> str:
    escaped, in_double, in_single = piece.groups()
    if in_double is not None:
        return _ESCAPED_IN_QUOTES.sub(r"\1", in_double)
    return str(escaped if escaped is not None else in_single)


def find_rom(command: str) -> Path | None:
    """The ROM named in a launch command. Prefers a file that exists; the first word is the program."""
    named = []
    for word in split_command(command)[1:]:
        if word.startswith("-") and "=" in word:
            word = word.split("=", 1)[1]
        if "/" in word and extension(word) in ROM_EXTENSIONS:
            named.append(Path(word))
    # `isfile` instead of `is_file`: before Python 3.14 the latter fails on a folder it may not read.
    named.reverse()  # emulators take the game last, after options such as config files
    return next((path for path in named if os.path.isfile(path)), named[0] if named else None)


@contextmanager
def open_rom(path: Path) -> Iterator[tuple[IO[bytes], str]]:
    """Opens a cartridge ROM, looking inside a zip or 7z. Gives the file and its extension."""
    kind = extension(path.name)
    if kind == "zip":
        with zipfile.ZipFile(path) as archive:
            game = _largest_rom([(info.filename, info.file_size, info) for info in archive.infolist()])
            with archive.open(game) as file:
                yield file, extension(game.filename)
        return

    with path.open("rb") as file:
        if kind == "7z":
            packed = SevenZip(file)
            entry = _largest_rom([(entry.name, entry.size, entry) for entry in packed.entries])
            yield packed.open(entry), extension(entry.name)
        else:
            yield file, kind


def _largest_rom(files: list[tuple[str, int, _File]]) -> _File:
    games = [
        (size, file)
        for name, size, file in files
        if extension(name) in CARTRIDGE_EXTENSIONS and not name.startswith("__MACOSX/")
    ]
    if not games:
        raise UnsupportedFile
    return max(games, key=lambda game: game[0])[1]
