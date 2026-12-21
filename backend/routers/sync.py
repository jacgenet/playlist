"""
Folder connection: the sync agent on Malcolm's computer pushes iTunes playlist XML here.

Admin endpoints (signed-in admin):
  POST   /api/sync/tokens          create a token for the agent (shown once)
  GET    /api/sync/tokens          list tokens and when each agent was last seen
  DELETE /api/sync/tokens/{id}     revoke a token
  GET    /api/sync/runs            recent uploads and what they imported

Agent endpoints (Authorization: Bearer <sync token>):
  GET    /api/sync/agent/ping      check the token and keep "last seen" fresh
  POST   /api/sync/agent/upload    upload iTunes Library.xml or an exported playlist (gzip allowed)
"""
import hashlib
import json
import secrets
from datetime import datetime, timezone
from typing import List, Optional

from fastapi import APIRouter, BackgroundTasks, Depends, File, HTTPException, UploadFile, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from pydantic import BaseModel
from sqlalchemy import func
from sqlalchemy.orm import Session

from auth import get_current_admin
from database import SessionLocal, get_db
from itunes_sync import (
    ITunesFile,
    auto_publish_enabled,
    class_date_from_name,
    content_hash,
    parse_upload,
    playlist_folder_name,
    playlist_tracks,
    select_class_playlists,
)
from metadata_enrichment import find_itunes_match
from models import Admin, Playlist, SyncedPlaylist, SyncRun, SyncToken, Track

router = APIRouter()
_bearer = HTTPBearer()

TOKEN_PREFIX = "spsync_"


def _hash_token(token: str) -> str:
    return hashlib.sha256(token.encode("utf-8")).hexdigest()


def _now() -> datetime:
    return datetime.now(timezone.utc)


# ---------------------------------------------------------------------------
# Schemas
# ---------------------------------------------------------------------------

class TokenCreate(BaseModel):
    name: str = "Malcolm's computer"


class TokenInfo(BaseModel):
    id: int
    name: str
    token_prefix: str
    created_at: Optional[datetime] = None
    last_seen_at: Optional[datetime] = None
    revoked_at: Optional[datetime] = None

    class Config:
        from_attributes = True


class TokenCreated(TokenInfo):
    token: str


class SyncRunInfo(BaseModel):
    id: int
    file_name: Optional[str] = None
    status: str
    message: Optional[str] = None
    details: Optional[list] = None
    created_at: Optional[datetime] = None


class SyncSettings(BaseModel):
    playlist_folder: str
    auto_publish: bool


class UploadResult(BaseModel):
    status: str
    message: str
    playlists: List[dict] = []


# ---------------------------------------------------------------------------
# Admin: tokens and status
# ---------------------------------------------------------------------------

@router.post("/tokens", response_model=TokenCreated)
def create_token(body: TokenCreate, db: Session = Depends(get_db), admin: Admin = Depends(get_current_admin)):
    token = TOKEN_PREFIX + secrets.token_urlsafe(32)
    row = SyncToken(
        name=body.name.strip() or "Sync agent",
        token_hash=_hash_token(token),
        token_prefix=token[: len(TOKEN_PREFIX) + 4],
        created_by=admin.id,
    )
    db.add(row)
    db.commit()
    db.refresh(row)
    return TokenCreated(**TokenInfo.model_validate(row).model_dump(), token=token)


@router.get("/tokens", response_model=List[TokenInfo])
def list_tokens(db: Session = Depends(get_db), admin: Admin = Depends(get_current_admin)):
    return db.query(SyncToken).order_by(SyncToken.created_at.desc()).all()


@router.delete("/tokens/{token_id}")
def revoke_token(token_id: int, db: Session = Depends(get_db), admin: Admin = Depends(get_current_admin)):
    row = db.query(SyncToken).filter(SyncToken.id == token_id).first()
    if not row:
        raise HTTPException(status_code=404, detail="Token not found")
    if not row.revoked_at:
        row.revoked_at = _now()
        db.commit()
    return {"message": "Token revoked"}


@router.get("/settings", response_model=SyncSettings)
def get_settings(admin: Admin = Depends(get_current_admin)):
    return SyncSettings(playlist_folder=playlist_folder_name(), auto_publish=auto_publish_enabled())


@router.get("/runs", response_model=List[SyncRunInfo])
def list_runs(limit: int = 20, db: Session = Depends(get_db), admin: Admin = Depends(get_current_admin)):
    runs = db.query(SyncRun).order_by(SyncRun.id.desc()).limit(min(limit, 100)).all()
    return [
        SyncRunInfo(
            id=r.id,
            file_name=r.file_name,
            status=r.status,
            message=r.message,
            details=json.loads(r.details) if r.details else None,
            created_at=r.created_at,
        )
        for r in runs
    ]


# ---------------------------------------------------------------------------
# Agent auth
# ---------------------------------------------------------------------------

def get_sync_token(
    credentials: HTTPAuthorizationCredentials = Depends(_bearer),
    db: Session = Depends(get_db),
) -> SyncToken:
    token = credentials.credentials
    row = None
    if token.startswith(TOKEN_PREFIX):
        row = db.query(SyncToken).filter(SyncToken.token_hash == _hash_token(token)).first()
    if not row or row.revoked_at:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Sync token is not valid or was revoked. Create a new one on the Folder sync page.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    row.last_seen_at = _now()
    db.commit()
    return row


@router.get("/agent/ping")
def agent_ping(token: SyncToken = Depends(get_sync_token)):
    return {"ok": True, "token_name": token.name, "playlist_folder": playlist_folder_name()}


# ---------------------------------------------------------------------------
# Agent upload
# ---------------------------------------------------------------------------

def _match_existing_tracks(existing: List[Track], incoming) -> tuple:
    """Pair incoming iTunes tracks with existing rows (same title + artist) so notes and links survive."""
    pool = {}
    for t in sorted(existing, key=lambda t: t.position):
        pool.setdefault((t.title.strip().lower(), t.artist.strip().lower()), []).append(t)
    pairs = []
    for it in incoming:
        bucket = pool.get((it.title.lower(), it.artist.lower()))
        pairs.append((it, bucket.pop(0) if bucket else None))
    leftovers = [t for bucket in pool.values() for t in bucket]
    return pairs, leftovers


def _new_track(playlist_id: int, position: int, it) -> Track:
    return Track(
        playlist_id=playlist_id,
        position=position,
        title=it.title,
        artist=it.artist,
        album=it.album,
        duration=it.duration,
        bpm=it.bpm,
        genre=it.genre,
        release_year=it.release_year,
    )


def sync_library(db: Session, lib: ITunesFile, owner_id: int) -> tuple:
    """Create or update app playlists from the class playlists in the file. Returns (results, new_track_ids)."""
    results = []
    new_tracks: List[Track] = []
    publish = auto_publish_enabled()

    for pl in select_class_playlists(lib):
        tracks = playlist_tracks(lib, pl)
        digest = content_hash(pl, tracks)
        link = db.query(SyncedPlaylist).filter(SyncedPlaylist.source_id == pl.source_id).first()
        if link is None:
            # The same playlist may arrive as an XML export and as a text export (which has no ID).
            by_name = db.query(SyncedPlaylist).filter(func.lower(SyncedPlaylist.source_name) == pl.name.lower()).first()
            if by_name and (pl.source_id.startswith("name:") or by_name.source_id.startswith("name:")):
                link = by_name

        if link and link.content_hash == digest:
            results.append({"name": pl.name, "action": "unchanged", "playlist_id": link.playlist_id})
            continue

        if not tracks:
            results.append({"name": pl.name, "action": "skipped", "reason": "no tracks with a title and artist"})
            continue

        if link is None:
            class_date = class_date_from_name(pl.name)
            playlist = Playlist(
                title=pl.name,
                description="",
                class_date=class_date or _now(),
                # Never auto-publish a playlist whose class date we had to guess.
                is_published=publish and class_date is not None,
                created_by=owner_id,
            )
            db.add(playlist)
            db.flush()
            for pos, it in enumerate(tracks, start=1):
                row = _new_track(playlist.id, pos, it)
                db.add(row)
                new_tracks.append(row)
            db.add(SyncedPlaylist(
                source_id=pl.source_id, source_name=pl.name, playlist_id=playlist.id,
                content_hash=digest, last_synced_at=_now(),
            ))
            results.append({
                "name": pl.name, "action": "created", "playlist_id": playlist.id,
                "tracks": len(tracks), "published": playlist.is_published,
                "class_date_found": class_date is not None,
            })
            continue

        playlist = db.query(Playlist).filter(Playlist.id == link.playlist_id).first()
        if playlist is None:
            # Deleted in the app on purpose: don't bring it back.
            link.content_hash = digest
            link.last_synced_at = _now()
            results.append({"name": pl.name, "action": "skipped", "reason": "deleted in the app"})
            continue

        # Update: keep title, description, date and publish state (those may have been edited in the app);
        # reorder tracks, keep edits on tracks that are still there, add new ones, drop removed ones.
        pairs, leftovers = _match_existing_tracks(list(playlist.tracks), tracks)
        for t in leftovers:
            db.delete(t)
        for pos, (it, row) in enumerate(pairs, start=1):
            if row is None:
                row = _new_track(playlist.id, pos, it)
                db.add(row)
                new_tracks.append(row)
            else:
                row.position = pos
        link.content_hash = digest
        link.source_name = pl.name
        link.last_synced_at = _now()
        results.append({
            "name": pl.name, "action": "updated", "playlist_id": playlist.id, "tracks": len(tracks),
            "added": sum(1 for _, r in pairs if r is None), "removed": len(leftovers),
        })

    db.commit()
    return results, [t.id for t in new_tracks]


async def enrich_tracks(track_ids: List[int]):
    """
    Add Apple Music links and artwork after the upload has been answered, but only for songs the store
    really has. Many class tracks are DJ edits that aren't on any mainstream service, and a wrong link
    is worse than none. (No YouTube search here: it can't be checked the same way.)
    """
    if not track_ids:
        return
    db = SessionLocal()
    try:
        for track_id in track_ids:
            track = db.query(Track).filter(Track.id == track_id).first()
            if not track:
                continue
            found = await find_itunes_match(track.title, track.artist) or {}
            for key in ("apple_music_url", "artwork_url", "release_year"):
                if found.get(key) and not getattr(track, key):
                    setattr(track, key, found[key])
            db.commit()
    except Exception as e:
        print(f"Sync enrichment error: {e}")
    finally:
        db.close()


@router.post("/agent/upload", response_model=UploadResult)
async def agent_upload(
    background: BackgroundTasks,
    file: UploadFile = File(...),
    token: SyncToken = Depends(get_sync_token),
    db: Session = Depends(get_db),
):
    file_name = file.filename or "upload.xml"
    run = SyncRun(token_id=token.id, file_name=file_name, status="error")
    try:
        lib = parse_upload(await file.read(), file_name)
        results, new_track_ids = sync_library(db, lib, token.created_by)
    except ValueError as e:
        db.rollback()
        run.message = str(e)
        db.add(run)
        db.commit()
        raise HTTPException(status_code=status.HTTP_422_UNPROCESSABLE_ENTITY, detail=str(e))

    counts = {}
    for r in results:
        counts[r["action"]] = counts.get(r["action"], 0) + 1
    summary = ", ".join(f"{n} {a}" for a, n in counts.items()) or "no class playlists found"
    run.status = "ok"
    run.message = summary
    run.details = json.dumps(results)
    db.add(run)
    db.commit()

    background.add_task(enrich_tracks, new_track_ids)
    return UploadResult(status="ok", message=summary, playlists=results)
