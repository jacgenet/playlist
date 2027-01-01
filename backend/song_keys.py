"""How a song and an artist are named in URLs, so the same song played in several classes
has one page.

A song is its artist line plus its full title (mix name included, since riders need the
exact version). An artist line such as "Chris Lake, Nathan Nicholson, Sammy Virji" is
split into single artists. "&" is left alone because it is part of many names
(Gabriel & Dresden, Chase & Status), except where both sides are already listed.
"""
import re
import unicodedata
from typing import List

_FEAT = re.compile(r"\s+(?:feat\.?|ft\.?|featuring)\s+", re.IGNORECASE)


def slugify(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode("ascii")
    text = text.lower().replace("&", " and ").replace("$", "s")
    text = re.sub(r"[^a-z0-9]+", "-", text).strip("-")
    return text or "untitled"


def split_artists(artist_line: str) -> List[str]:
    line = _FEAT.sub(", ", (artist_line or "").strip())
    parts = [p.strip() for p in line.split(",") if p.strip()]
    names: List[str] = []
    seen = set()
    for part in parts:
        if " & " in part:
            sides = [s.strip().lower() for s in part.split(" & ")]
            if all(s in seen for s in sides):
                continue
        key = part.lower()
        if key not in seen:
            seen.add(key)
            names.append(part)
    return names


def artist_slug(name: str) -> str:
    return slugify(name)


def song_slug(title: str, artist_line: str) -> str:
    return f"{slugify(title)}--{slugify(artist_line)}"[:200]
