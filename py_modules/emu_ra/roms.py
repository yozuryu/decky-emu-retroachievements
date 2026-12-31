"""Finds the ROM a shortcut launches, and reads it."""

import lzma
import os.path
import re
import zipfile
import zlib
from collections.abc import Iterator
from contextlib import contextmanager
from pathlib import Path
from typing import IO

from .systems import CARTRIDGE_EXTENSIONS, UNSUPPORTED_EXTENSIONS, extension

ROM_EXTENSIONS = CARTRIDGE_EXTENSIONS | UNSUPPORTED_EXTENSIONS | {"zip"}

# `shlex` would do this, but the Python inside Decky Loader does not include it.
_WORD = re.compile(r"""(?:\\.|[^ \t\r\n"'\\]|"(?:\\.|[^"\\])*"|'[^']*')+""", re.DOTALL)
_PIECE = re.compile(r"""\\(.)|"((?:\\.|[^"\\])*)"|'([^']*)'""", re.DOTALL)
_ESCAPED_IN_QUOTES = re.compile(r"""\\(["\\])""")

# What reading a damaged zip can raise. RuntimeError is for passwords and rare kinds of compression.
DAMAGED_ZIP: tuple[type[Exception], ...] = (
    zipfile.BadZipFile,
    zlib.error,
    lzma.LZMAError,
    EOFError,
    RuntimeError,
    ValueError,
)
try:
    from compression.zstd import ZstdError  # new in Python 3.14
except ImportError:
    pass
else:
    DAMAGED_ZIP += (ZstdError,)


class UnsupportedFile(Exception):
    """The file is of a kind this plugin cannot identify."""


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
