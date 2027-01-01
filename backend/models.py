from sqlalchemy import Column, Integer, String, DateTime, Text, Boolean, ForeignKey, Float
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from database import Base

class Admin(Base):
    __tablename__ = "admins"
    
    id = Column(Integer, primary_key=True, index=True)
    email = Column(String, unique=True, index=True, nullable=False)
    hashed_password = Column(String, nullable=False)
    is_active = Column(Boolean, default=True)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())

class Playlist(Base):
    __tablename__ = "playlists"
    
    id = Column(Integer, primary_key=True, index=True)
    title = Column(String, nullable=False)
    description = Column(Text)
    class_date = Column(DateTime(timezone=True), nullable=False)
    is_published = Column(Boolean, default=False)
    created_by = Column(Integer, ForeignKey("admins.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    creator = relationship("Admin", back_populates="playlists")
    tracks = relationship("Track", back_populates="playlist", cascade="all, delete-orphan")

class Track(Base):
    __tablename__ = "tracks"
    
    id = Column(Integer, primary_key=True, index=True)
    playlist_id = Column(Integer, ForeignKey("playlists.id"), nullable=False)
    position = Column(Integer, nullable=False)
    title = Column(String, nullable=False)
    artist = Column(String, nullable=False)
    album = Column(String)
    duration = Column(Float)  # Duration in seconds
    bpm = Column(Integer)
    genre = Column(String)
    notes = Column(Text)
    
    # External links
    apple_music_url = Column(String)
    youtube_url = Column(String)
    spotify_url = Column(String)
    
    # Metadata
    artwork_url = Column(String)
    release_year = Column(Integer)
    
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    updated_at = Column(DateTime(timezone=True), onupdate=func.now())
    
    # Relationships
    playlist = relationship("Playlist", back_populates="tracks")

    # Keys for the public song and artist pages (see song_keys.py)
    @property
    def song_slug(self):
        from song_keys import song_slug
        return song_slug(self.title, self.artist)

    @property
    def artists(self):
        from song_keys import artist_slug, split_artists
        return [{"name": n, "slug": artist_slug(n)} for n in split_artists(self.artist)]

# Add back reference to Admin
Admin.playlists = relationship("Playlist", back_populates="creator")


class SyncToken(Base):
    """API token used by the sync agent on Malcolm's computer (never a password)."""
    __tablename__ = "sync_tokens"

    id = Column(Integer, primary_key=True, index=True)
    name = Column(String, nullable=False)
    token_hash = Column(String, unique=True, index=True, nullable=False)  # sha256 of the token
    token_prefix = Column(String, nullable=False)  # first characters, to tell tokens apart in the UI
    created_by = Column(Integer, ForeignKey("admins.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    last_seen_at = Column(DateTime(timezone=True))
    revoked_at = Column(DateTime(timezone=True))

    creator = relationship("Admin")


class SyncedPlaylist(Base):
    """Links an iTunes playlist (by its persistent ID) to the app playlist it was imported into."""
    __tablename__ = "synced_playlists"

    id = Column(Integer, primary_key=True, index=True)
    source_id = Column(String, unique=True, index=True, nullable=False)  # iTunes Playlist Persistent ID
    source_name = Column(String)
    # No FK constraint on purpose: if an admin deletes the playlist, we remember that and don't re-import it.
    playlist_id = Column(Integer, index=True)
    content_hash = Column(String)
    last_synced_at = Column(DateTime(timezone=True), server_default=func.now())


class SyncRun(Base):
    """One upload from the sync agent, and what happened to it."""
    __tablename__ = "sync_runs"

    id = Column(Integer, primary_key=True, index=True)
    token_id = Column(Integer, ForeignKey("sync_tokens.id"))
    file_name = Column(String)
    status = Column(String, nullable=False)  # "ok" or "error"
    message = Column(Text)
    details = Column(Text)  # JSON: per-playlist results
    created_at = Column(DateTime(timezone=True), server_default=func.now())
