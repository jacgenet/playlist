"""
Sync iTunes playlists sent by the sync agent on Malcolm's computer.

The agent uploads either:
  * the whole "iTunes Library.xml" (iTunes > Preferences > Advanced > "Share iTunes Library XML
    with other applications"). Only playlists inside the class folder (SYNC_PLAYLIST_FOLDER,
    default "Spin Classes") are imported.
  * a single exported playlist (File > Library > Export Playlist). Every playlist in the file is
    imported. Both export formats work: "XML files" (the same Apple plist format as the library)
    and "Text files" (tab-separated, often UTF-16, named after the playlist).
 The library can be tens of MB, so it is parsed as a stream
and only the fields we need are kept.
"""
import gzip
import hashlib
import io
import json
import os
import re
import csv
import xml.etree.ElementTree as ET
from dataclasses import dataclass, field
from datetime import datetime, timezone
from typing import Dict, List, Optional
from zoneinfo import ZoneInfo

from itunes_parser import parse_plist_value

MAX_XML_BYTES = 300 * 1024 * 1024  # refuse anything bigger once unzipped


def playlist_folder_name() -> str:
    return os.getenv("SYNC_PLAYLIST_FOLDER", "Spin Classes").strip()


def auto_publish_enabled() -> bool:
    return os.getenv("SYNC_AUTO_PUBLISH", "false").strip().lower() in ("1", "true", "yes", "on")


def class_timezone() -> ZoneInfo:
    try:
        return ZoneInfo(os.getenv("CLASS_TIMEZONE", "UTC"))
    except Exception:
        return ZoneInfo("UTC")


# ---------------------------------------------------------------------------
# Parsing
# ---------------------------------------------------------------------------

@dataclass
class ITunesTrack:
    title: str
    artist: str
    album: Optional[str] = None
    duration: Optional[float] = None  # seconds
    bpm: Optional[int] = None
    genre: Optional[str] = None
    release_year: Optional[int] = None


@dataclass
class ITunesPlaylist:
    source_id: str
    name: str
    parent_id: Optional[str] = None
    is_folder: bool = False
    is_master: bool = False
    is_special: bool = False  # built-in lists like Music, Movies, Podcasts
    track_ids: List[int] = field(default_factory=list)


@dataclass
class ITunesFile:
    tracks: Dict[int, ITunesTrack]
    playlists: List[ITunesPlaylist]

    @property
    def is_full_library(self) -> bool:
        # A full library has the hidden "Library" master playlist; a single exported playlist doesn't.
        return any(p.is_master for p in self.playlists)


def maybe_gunzip(data: bytes) -> bytes:
    if data[:2] == b"\x1f\x8b":
        with gzip.GzipFile(fileobj=io.BytesIO(data)) as gz:
            out = gz.read(MAX_XML_BYTES + 1)
        if len(out) > MAX_XML_BYTES:
            raise ValueError("File is too large")
        return out
    return data


def _track_from_dict(info: dict) -> Optional[ITunesTrack]:
    name = (info.get("Name") or "").strip()
    artist = (info.get("Artist") or info.get("Album Artist") or "").strip()
    if not name or not artist:
        return None
    total_ms = info.get("Total Time")
    return ITunesTrack(
        title=name,
        artist=artist,
        album=info.get("Album") or None,
        duration=(total_ms / 1000) if isinstance(total_ms, (int, float)) and total_ms else None,
        bpm=info.get("BPM") if isinstance(info.get("BPM"), int) else None,
        genre=info.get("Genre") or None,
        release_year=info.get("Year") if isinstance(info.get("Year"), int) else None,
    )


def _playlist_from_dict(info: dict) -> Optional[ITunesPlaylist]:
    source_id = info.get("Playlist Persistent ID")
    if not source_id:
        return None
    items = info.get("Playlist Items") or []
    return ITunesPlaylist(
        source_id=source_id,
        name=(info.get("Name") or "Untitled playlist").strip(),
        parent_id=info.get("Parent Persistent ID"),
        is_folder=bool(info.get("Folder")),
        is_master=bool(info.get("Master")),
        is_special=bool(info.get("Distinguished Kind")) or info.get("Visible") is False,
        track_ids=[i.get("Track ID") for i in items if isinstance(i, dict) and i.get("Track ID") is not None],
    )


def _parse_array(elem) -> list:
    """Playlist Items is an <array> of dicts."""
    out = []
    for child in elem:
        if child.tag == "dict":
            out.append(_parse_dict(child))
    return out


def _parse_dict(elem) -> dict:
    result = {}
    children = list(elem)
    for i in range(0, len(children) - 1, 2):
        key, value = children[i], children[i + 1]
        if key.tag != "key":
            continue
        if value.tag == "array":
            result[key.text] = _parse_array(value)
        elif value.tag == "dict":
            result[key.text] = _parse_dict(value)
        else:
            # Same scalar handling as the manual-import parser.
            result[key.text] = parse_plist_value(value)
    return result


def looks_like_text_export(data: bytes) -> bool:
    if data[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return True
    head = data[:200].lstrip(b"\xef\xbb\xbf \t\r\n")
    return not head.startswith(b"<")


def _decode_text(data: bytes) -> str:
    if data[:2] in (b"\xff\xfe", b"\xfe\xff"):
        return data.decode("utf-16")
    try:
        return data.decode("utf-8-sig")
    except UnicodeDecodeError:
        return data.decode("cp1252", errors="replace")


def _int_or_none(value: Optional[str]) -> Optional[int]:
    try:
        return int(str(value).strip())
    except (TypeError, ValueError):
        return None


def playlist_name_from_file_name(file_name: str) -> str:
    name = os.path.basename(file_name.replace("\\", "/"))
    for ext in (".gz", ".txt", ".xml"):
        if name.lower().endswith(ext):
            name = name[: -len(ext)]
    return name.strip() or "Untitled playlist"


def parse_itunes_text(data: bytes, file_name: str) -> ITunesFile:
    """
    iTunes "Export Playlist" as Text files: one header row (Name, Artist, Album, Genre, Time, Year...)
    then one tab-separated row per song, in playlist order. Time is in seconds. The playlist name is
    the file name, and there is no persistent ID, so the name identifies the playlist.
    """
    rows = list(csv.reader(io.StringIO(_decode_text(data)), delimiter="\t"))
    if not rows or "Name" not in rows[0] or "Artist" not in rows[0]:
        raise ValueError("Not an iTunes playlist text export (no Name and Artist columns)")
    header = [h.strip() for h in rows[0]]
    tracks: Dict[int, ITunesTrack] = {}
    for i, row in enumerate(rows[1:], start=1):
        info = dict(zip(header, (c.strip() for c in row)))
        if not info.get("Name") or not info.get("Artist"):
            continue
        seconds = _int_or_none(info.get("Time"))
        tracks[i] = ITunesTrack(
            title=info["Name"],
            artist=info["Artist"],
            album=info.get("Album") or None,
            duration=float(seconds) if seconds else None,
            bpm=_int_or_none(info.get("Beats Per Minute") or info.get("BPM")),
            genre=info.get("Genre") or None,
            release_year=_int_or_none(info.get("Year")),
        )
    name = playlist_name_from_file_name(file_name)
    playlist = ITunesPlaylist(source_id="name:" + name.lower(), name=name, track_ids=list(tracks))
    return ITunesFile(tracks=tracks, playlists=[playlist])


def parse_upload(data: bytes, file_name: str) -> ITunesFile:
    """Any file the agent sends: library XML, exported playlist XML, or exported playlist text."""
    data = maybe_gunzip(data)
    if looks_like_text_export(data):
        return parse_itunes_text(data, file_name)
    return parse_itunes_file(data)


def parse_itunes_file(data: bytes) -> ITunesFile:
    """Stream-parse an iTunes library or exported playlist plist."""
    data = maybe_gunzip(data)
    tracks: Dict[int, ITunesTrack] = {}
    playlists: List[ITunesPlaylist] = []

    depth = 0
    top_key = None   # last <key> seen directly inside the top-level dict
    section = None   # "Tracks" / "Playlists" while inside that section
    saw_plist = False

    try:
        for event, elem in ET.iterparse(io.BytesIO(data), events=("start", "end")):
            if event == "start":
                depth += 1
                if depth == 1:
                    saw_plist = elem.tag == "plist"
                elif depth == 3 and elem.tag in ("dict", "array"):
                    section = top_key
                continue

            # event == "end"
            if depth == 3 and elem.tag == "key":
                top_key = elem.text
            elif depth == 3 and elem.tag in ("dict", "array"):
                section = None
            elif depth == 4 and section == "Tracks" and elem.tag == "dict":
                info = _parse_dict(elem)
                track = _track_from_dict(info)
                if track and isinstance(info.get("Track ID"), int):
                    tracks[info["Track ID"]] = track
                elem.clear()
            elif depth == 4 and section == "Playlists" and elem.tag == "dict":
                playlist = _playlist_from_dict(_parse_dict(elem))
                if playlist:
                    playlists.append(playlist)
                elem.clear()
            depth -= 1
    except ET.ParseError as e:
        raise ValueError(f"Invalid XML: {e}")

    if not saw_plist:
        raise ValueError("Not an iTunes library or playlist file (no plist root)")
    if not playlists:
        raise ValueError("No playlists found in the file")
    return ITunesFile(tracks=tracks, playlists=playlists)


# ---------------------------------------------------------------------------
# Choosing which playlists to publish
# ---------------------------------------------------------------------------

def select_class_playlists(lib: ITunesFile, folder_name: Optional[str] = None) -> List[ITunesPlaylist]:
    """
    Full library: playlists anywhere under the class folder (nested folders are fine).
    Exported file: every real playlist in it.
    Raises ValueError with a helpful message if the class folder doesn't exist.
    """
    candidates = [p for p in lib.playlists if not p.is_folder and not p.is_master and not p.is_special]
    if not lib.is_full_library:
        return candidates

    folder_name = folder_name or playlist_folder_name()
    folders = {p.source_id: p for p in lib.playlists if p.is_folder}
    class_folder_ids = {fid for fid, f in folders.items() if f.name.lower() == folder_name.lower()}
    if not class_folder_ids:
        names = ", ".join(sorted(f.name for f in folders.values())) or "none"
        raise ValueError(
            f'No playlist folder named "{folder_name}" in the iTunes library. '
            f"Folders found: {names}."
        )

    def under_class_folder(p: ITunesPlaylist) -> bool:
        seen = set()
        parent = p.parent_id
        while parent and parent not in seen:
            if parent in class_folder_ids:
                return True
            seen.add(parent)
            parent = folders[parent].parent_id if parent in folders else None
        return False

    return [p for p in candidates if under_class_folder(p)]


# ---------------------------------------------------------------------------
# Class date from the playlist name (PRD W4 / open question Q15)
# ---------------------------------------------------------------------------

_DATE_PATTERNS = [
    # 2026-12-16, 2026.12.16, 2026_12_16
    (re.compile(r"(?<!\d)(\d{4})[-._/](\d{1,2})[-._/](\d{1,2})(?!\d)"), ("y", "m", "d")),
    # 12/16/2026, 12-16-26, 12.16.26 (US order)
    (re.compile(r"(?<!\d)(\d{1,2})[-./](\d{1,2})[-./](\d{4}|\d{2})(?!\d)"), ("m", "d", "y")),
]
_TIME_PATTERN = re.compile(r"(?<![\d:])(\d{1,2})(?::(\d{2}))?\s*(am|pm|a|p)\b", re.IGNORECASE)
_TIME_24_PATTERN = re.compile(r"(?<![\d:])([01]?\d|2[0-3])[:h]([0-5]\d)(?![\d:])")


def class_date_from_name(name: str) -> Optional[datetime]:
    """Find a date (and optional time) in a playlist name like "2026-12-16 Tue 6pm Climb"."""
    date = None
    rest = name
    for pattern, order in _DATE_PATTERNS:
        m = pattern.search(name)
        if not m:
            continue
        parts = dict(zip(order, (int(g) for g in m.groups())))
        if parts["y"] < 100:
            parts["y"] += 2000
        try:
            date = datetime(parts["y"], parts["m"], parts["d"])
        except ValueError:
            continue
        rest = name[: m.start()] + " " + name[m.end():]
        break
    if date is None:
        return None

    hour, minute = 0, 0
    m = _TIME_PATTERN.search(rest)
    if m:
        hour = int(m.group(1)) % 12
        minute = int(m.group(2) or 0)
        if m.group(3).lower().startswith("p"):
            hour += 12
    else:
        m = _TIME_24_PATTERN.search(rest)
        if m:
            hour, minute = int(m.group(1)), int(m.group(2))
    if hour > 23 or minute > 59:
        hour, minute = 0, 0

    local = date.replace(hour=hour, minute=minute, tzinfo=class_timezone())
    return local.astimezone(timezone.utc)


# ---------------------------------------------------------------------------
# Hashing
# ---------------------------------------------------------------------------

def playlist_tracks(lib: ITunesFile, playlist: ITunesPlaylist) -> List[ITunesTrack]:
    return [lib.tracks[t] for t in playlist.track_ids if t in lib.tracks]


def content_hash(playlist: ITunesPlaylist, tracks: List[ITunesTrack]) -> str:
    payload = json.dumps(
        [playlist.name, [[t.title, t.artist, t.album, t.duration, t.bpm] for t in tracks]],
        ensure_ascii=False,
    )
    return hashlib.sha256(payload.encode("utf-8")).hexdigest()
