"""Public song and artist pages: every published class a song or an artist appears in."""
from datetime import datetime
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.orm import Session, joinedload

from database import get_db
from models import Playlist
from song_keys import artist_slug, song_slug, split_artists

router = APIRouter()

WARMUP_COUNT = 2
MAIN_COUNT = 12


def _appearances(db: Session):
    """Every track in every published class, with its place in that class."""
    playlists = (
        db.query(Playlist)
        .options(joinedload(Playlist.tracks))
        .filter(Playlist.is_published == True)  # noqa: E712
        .all()
    )
    for p in playlists:
        tracks = sorted(p.tracks, key=lambda t: ((t.position if t.position is not None else 0), t.id))
        total = len(tracks)
        clock = 0.0
        for i, t in enumerate(tracks):
            if i < WARMUP_COUNT:
                section = "warmup"
            elif i < MAIN_COUNT or total <= MAIN_COUNT:
                section = "ride"
            else:
                section = "backup"
            start = None if section == "backup" else clock
            if section != "backup":
                clock += t.duration or 0
            yield p, t, i + 1, section, start


def _play(p: Playlist, number: int, section: str, start: Optional[float]):
    return {
        "playlist_id": p.id,
        "playlist_title": p.title,
        "class_date": p.class_date.isoformat() if isinstance(p.class_date, datetime) else p.class_date,
        "number": number,
        "section": section,
        "start": start,
    }


def _merge_song(song: dict, t):
    """Keep the most complete details across copies of the same song."""
    for field in ("duration", "bpm", "genre", "album", "release_year", "artwork_url",
                  "apple_music_url", "spotify_url", "youtube_url"):
        if not song.get(field) and getattr(t, field, None):
            song[field] = getattr(t, field)


def _new_song(t):
    return {
        "slug": song_slug(t.title, t.artist),
        "title": t.title,
        "artist": t.artist,
        "artists": [{"name": n, "slug": artist_slug(n)} for n in split_artists(t.artist)],
        "plays": [],
    }


def _sort_plays(plays):
    plays.sort(key=lambda x: x["class_date"] or "", reverse=True)
    return plays


@router.get("/songs/{slug}")
async def get_song(slug: str, db: Session = Depends(get_db)):
    song = None
    for p, t, number, section, start in _appearances(db):
        if song_slug(t.title, t.artist) != slug:
            continue
        if song is None:
            song = _new_song(t)
        _merge_song(song, t)
        song["plays"].append(_play(p, number, section, start))
    if song is None:
        raise HTTPException(status_code=404, detail="Song not found")
    _sort_plays(song["plays"])

    # Other songs by the first listed artist.
    more = {}
    lead = song["artists"][0]["slug"] if song["artists"] else None
    if lead:
        for p, t, number, section, start in _appearances(db):
            key = song_slug(t.title, t.artist)
            if key == slug or lead not in [artist_slug(n) for n in split_artists(t.artist)]:
                continue
            entry = more.setdefault(key, {"slug": key, "title": t.title, "artist": t.artist, "last_played": None})
            date = p.class_date.isoformat() if isinstance(p.class_date, datetime) else p.class_date
            if date and (entry["last_played"] is None or date > entry["last_played"]):
                entry["last_played"] = date
    song["more_by_artist"] = sorted(more.values(), key=lambda x: x["last_played"] or "", reverse=True)[:8]
    return song


@router.get("/artists/{slug}")
async def get_artist(slug: str, db: Session = Depends(get_db)):
    name = None
    songs: dict = {}
    classes: dict = {}
    for p, t, number, section, start in _appearances(db):
        names = split_artists(t.artist)
        match = next((n for n in names if artist_slug(n) == slug), None)
        if not match:
            continue
        name = name or match
        key = song_slug(t.title, t.artist)
        if key not in songs:
            songs[key] = _new_song(t)
        _merge_song(songs[key], t)
        songs[key]["plays"].append(_play(p, number, section, start))
        c = classes.setdefault(p.id, {**_play(p, number, section, start), "song_count": 0})
        c["song_count"] += 1
    if name is None:
        raise HTTPException(status_code=404, detail="Artist not found")
    song_list = list(songs.values())
    for s in song_list:
        _sort_plays(s["plays"])
    song_list.sort(key=lambda s: s["plays"][0]["class_date"] or "", reverse=True)
    class_list = sorted(classes.values(), key=lambda c: c["class_date"] or "", reverse=True)
    for c in class_list:
        for k in ("number", "section", "start"):
            c.pop(k, None)
    return {"slug": slug, "name": name, "songs": song_list, "classes": class_list}
