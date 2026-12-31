"""Reads the sectors of a disc and finds the files on it, whichever kind of file the disc is stored in.

Follows the CD reader in RA's rcheevos (MIT), src/hash/rc_cdreader.c, so that both see the same sectors.
"""

import os.path
import re
from collections.abc import Iterator
from contextlib import contextmanager
from dataclasses import dataclass
from pathlib import Path
from typing import IO

from .chd import CD_FRAME_SIZE, Chd
from .hashing import NotAGame
from .images import plain_image

SECTOR = 2048  # the data in a sector, without what surrounds it in a raw image
RAW_SECTOR = 2352
SYNC = b"\0" + b"\xff" * 10 + b"\0"
MAX_PLAYLIST = 64 * 1024

# How each kind of track is stored: the size of a sector, what comes before its data, and the size of the data.
LAYOUTS = {
    "MODE1/2048": (2048, 0, SECTOR),
    "MODE1/2352": (RAW_SECTOR, 16, SECTOR),
    "MODE2/2336": (2336, 8, SECTOR),
    "MODE2/2352": (RAW_SECTOR, 24, SECTOR),
    "AUDIO": (RAW_SECTOR, 0, RAW_SECTOR),
}
CHD_LAYOUTS = {
    "MODE1": "MODE1/2048",
    "MODE1_RAW": "MODE1/2352",
    "MODE2": "MODE2/2336",
    "MODE2_FORM1": "MODE1/2048",
    "MODE2_FORM_MIX": "MODE2/2336",
    "MODE2_RAW": "MODE2/2352",
}

_CUE_LINE = re.compile(r'\s*(FILE|TRACK|INDEX|REM\s+SESSION)\s+(?:"([^"]*)"|(\S+))\s*(\S*)', re.IGNORECASE)
_GDI_LINE = re.compile(r'\s*(\d+)\s+(\d+)\s+(\d+)\s+(\d+)\s+(?:"([^"]*)"|(\S+))')


@dataclass
class Track:
    number: int
    kind: str  # one of LAYOUTS
    file: Path | IO[bytes]
    offset: int = 0  # where the track starts in the file, in bytes
    first: int = 0  # the number of the track's first sector on the disc
    pregap: int = 0  # how many sectors come before the track's own data
    sectors: int = 0
    session: int = 1
    stride: int = 0  # from one sector to the next, if not the size of a sector
    is_bounded: bool = False  # if what follows the track in the file is not the next track
    is_first_certain: bool = False  # or else the sectors themselves may say otherwise

    @property
    def is_data(self) -> bool:
        return self.kind.startswith("MODE")


class OpenTrack:
    def __init__(self, track: Track, file: IO[bytes]) -> None:
        self._track = track
        self._file = file
        self.first = track.first
        self._stride, self._skipped, self._size = LAYOUTS.get(track.kind, LAYOUTS["AUDIO"])
        self._find_layout()

    @property
    def start(self) -> int:
        """The sector where the track's own data starts."""
        return self.first + self._track.pregap

    def read(self, sector: int, size: int = SECTOR) -> bytes:
        """Reads from the start of a sector, by its number on the disc. Gives less past the end."""
        data = b""
        while size > 0 and sector >= self.first:
            if self._track.is_bounded and sector >= self.first + self._track.sectors:
                break
            wanted = min(size, self._size)
            self._file.seek(self._track.offset + (sector - self.first) * self._stride + self._skipped)
            part = self._file.read(wanted)
            data += part
            if len(part) < wanted:
                break
            size -= wanted
            sector += 1
        return data

    def _find_layout(self) -> None:
        """Works out the layout from the sector that starts the file system, because a .cue is sometimes wrong."""
        sector = 16 + self._track.pregap
        for size in (RAW_SECTOR, 2336, 2048):
            stride = self._track.stride or size
            self._file.seek(self._track.offset + sector * stride)
            head = self._file.read(32)
            if size != 2048 and head.startswith(SYNC):
                self._stride, self._skipped, self._size = stride, 24 if head[25:30] == b"CD001" else 16, SECTOR
                if not self._track.is_first_certain:
                    minutes, seconds, frames = ((byte >> 4) * 10 + (byte & 15) for byte in head[12:15])
                    self.first = (minutes * 60 + seconds) * 75 + frames - 150 - sector
                return
            if size == 2048 and head[1:6] == b"CD001":
                self._stride, self._skipped, self._size = stride, 0, SECTOR
                return
        self._stride = self._track.stride or self._stride


class Disc:
    def __init__(self, tracks: list[Track], image: IO[bytes] | None = None) -> None:
        self.tracks = tracks
        self.image = image  # the whole disc, if it is stored as one plain image
        self._files: dict[Path, IO[bytes]] = {}

    def open(self, track: Track | None) -> OpenTrack:
        if track is None:
            raise NotAGame
        if not isinstance(track.file, Path):
            return OpenTrack(track, track.file)
        if track.file not in self._files:
            self._files[track.file] = track.file.open("rb")
        return OpenTrack(track, self._files[track.file])

    def track(self, number: int) -> Track | None:
        return next((track for track in self.tracks if track.number == number), None)

    def first_data_track(self) -> Track | None:
        return next((track for track in self.tracks if track.is_data), None)

    def largest_data_track(self) -> Track | None:
        return max((t for t in self.tracks if t.is_data), key=lambda track: track.sectors, default=None)

    def close(self) -> None:
        for file in self._files.values():
            file.close()


@contextmanager
def open_disc(path: Path) -> Iterator[Disc]:
    """Opens a .cue, .gdi, .chd or an image of a whole disc."""
    kind = path.suffix.lower()
    if kind in (".cue", ".gdi"):
        text = path.read_text("utf-8", "replace")
        disc = Disc(_cue_tracks(text, path.parent) if kind == ".cue" else _gdi_tracks(text, path.parent))
        try:
            yield disc
        finally:
            disc.close()
        return
    with path.open("rb") as file:
        yield _chd_disc(Chd(file)) if kind == ".chd" else _image_disc(plain_image(file))


def first_in_playlist(path: Path) -> Path:
    """The first disc in an .m3u, which is the one RA hashes."""
    with path.open("rb") as file:
        lines = file.read(MAX_PLAYLIST).decode("utf-8", "replace").splitlines()
    for line in lines:
        if line.strip() and not line.startswith("#"):
            return path.parent / line.strip()
    raise NotAGame


def _image_disc(image: IO[bytes]) -> Disc:
    size = image.seek(0, os.SEEK_END)
    kind = next((kind for kind in ("MODE2/2352", "MODE1/2048", "MODE2/2336") if size % LAYOUTS[kind][0] == 0), None)
    # An image cut short still has its file system, which says how it is stored.
    return Disc([Track(1, kind or "MODE1/2048", image, sectors=size // SECTOR)], image)


def _size(path: Path) -> int:
    return os.path.getsize(path) if os.path.isfile(path) else 0


def _cue_tracks(text: str, folder: Path) -> list[Track]:
    tracks: list[Track] = []
    file = folder
    file_first = 0  # the number on the disc of the file's first sector
    session = 1
    number, kind = 0, ""
    index = -1  # the track's first sector within its file

    def finish_file() -> int:
        """Measures the last track in a file, which ends where the file does."""
        if not tracks or tracks[-1].file != file:
            return file_first
        size = LAYOUTS.get(tracks[-1].kind, LAYOUTS["AUDIO"])[0]
        in_file = _size(file) // size
        tracks[-1].sectors = file_first + in_file - tracks[-1].first
        return file_first + in_file

    for line in text.splitlines():
        match = _CUE_LINE.match(line)
        if not match:
            continue
        word, quoted, plain, extra = match.groups()
        word, value = word.upper(), quoted if quoted is not None else plain
        if word == "FILE":
            file_first = finish_file()
            file = folder / value
        elif word == "TRACK":
            number, kind, index = _int(value), extra.upper(), -1
        elif word == "INDEX":
            minutes, seconds, frames = (_int(part) for part in f"{extra}:0:0".split(":")[:3])
            sector = (minutes * 60 + seconds) * 75 + frames
            if index < 0:
                index = sector
                offset = 0
                previous = tracks[-1] if tracks else None
                if previous and previous.file == file:
                    previous.sectors = file_first + index - previous.first
                    size = LAYOUTS.get(previous.kind, LAYOUTS["AUDIO"])[0]
                    offset = previous.offset + previous.sectors * size
                tracks.append(Track(number, kind, file, offset, file_first + index, session=session))
            if _int(value) == 1 and tracks:
                tracks[-1].pregap = max(0, sector - index)
        else:
            session = _int(value)
    finish_file()
    return tracks


def _gdi_tracks(text: str, folder: Path) -> list[Track]:
    tracks = []
    for line in text.splitlines()[1:]:
        match = _GDI_LINE.match(line)
        if match:
            number, first, kind, size, quoted, plain = match.groups()
            file = folder / (quoted if quoted is not None else plain)
            tracks.append(
                Track(
                    int(number),
                    f"MODE1/{size}" if kind == "4" else "AUDIO",
                    file,
                    first=int(first),
                    sectors=_size(file) // max(1, int(size)),
                    is_first_certain=True,
                )
            )
    return tracks


def _chd_disc(chd: Chd) -> Disc:
    if chd.unit_size != CD_FRAME_SIZE:  # a DVD or a UMD
        return _image_disc(chd.data)

    tracks = []
    first = place = 0
    for tag, data in chd.metadata():
        if tag not in (b"CHTR", b"CHT2", b"CHT3", b"CHGD", b"CHGT"):
            continue
        words = data.decode("ascii", "replace").rstrip("\0").split()
        info = dict(word.split(":", 1) for word in words if ":" in word)
        sectors, pregap = _int(info.get("FRAMES", "")), _int(info.get("PREGAP", ""))
        is_stored = info.get("PGTYPE", "").startswith("V")  # or the pregap was only silence, and left out
        first += 0 if is_stored else pregap
        tracks.append(
            Track(
                _int(info.get("TRACK", "")),
                CHD_LAYOUTS.get(info.get("TYPE", ""), "AUDIO"),
                chd.data,
                place * CD_FRAME_SIZE,
                first,
                pregap if is_stored else 0,
                sectors,
                _int(info.get("SESSION", "1")),
                CD_FRAME_SIZE,
                is_bounded=True,
                is_first_certain=tag in (b"CHGD", b"CHGT"),
            )
        )
        first += sectors + _int(info.get("POSTGAP", ""))
        place += -(-sectors // 4) * 4  # chdman rounds each track up
    return Disc(tracks)


def _int(text: str) -> int:
    match = re.match(r"\d+", text)
    return int(match[0]) if match else 0


@dataclass(frozen=True)
class DiscFile:
    path: bytes
    sector: int
    size: int
    is_folder: bool


class FileSystem:
    """The files on a disc with an ISO 9660 file system."""

    def __init__(self, track: OpenTrack) -> None:
        self._track = track
        head = track.read(track.start + 16, 256)
        self._root: DiscFile | None = None
        if len(head) == 256 and head.startswith(b"\x01CD001"):
            self._root = self._entry(head[156:])

    def find(self, path: bytes) -> DiscFile | None:
        *folders, name = path.lower().split(b"\\")
        here = self._root
        for folder in folders:
            here = next((f for f in self._list(here) if f.path.lower() == folder and f.is_folder), None)
        return next((f for f in self._list(here) if f.path.lower().partition(b";")[0] == name and f.sector), None)

    def read(self, file: DiscFile, size: int) -> Iterator[bytes]:
        """Gives up to `size` bytes, a sector at a time. A disc that was cut short gives less."""
        for sector in range(file.sector, file.sector + -(-size // SECTOR)):
            data = self._track.read(sector, min(size, SECTOR))
            yield data
            if len(data) < min(size, SECTOR):
                return
            size -= len(data)

    def _list(self, folder: DiscFile | None) -> Iterator[DiscFile]:
        if folder is None:
            return
        for sector in range(folder.sector, folder.sector + max(1, -(-folder.size // SECTOR))):
            data = self._track.read(sector)
            if len(data) < SECTOR:
                return
            place = 0
            while place < SECTOR - 34 and data[place]:
                yield self._entry(data[place:])
                place += data[place]

    @staticmethod
    def _entry(record: bytes) -> DiscFile:
        return DiscFile(
            record[33 : 33 + record[32]],
            int.from_bytes(record[2:5], "little"),
            int.from_bytes(record[10:14], "little"),
            bool(record[25] & 2),
        )
