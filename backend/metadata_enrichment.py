import httpx
import os
from typing import Dict, Any, Optional
from dotenv import load_dotenv

load_dotenv()

# API Keys
ITUNES_API_BASE = "https://itunes.apple.com/search"
YOUTUBE_API_BASE = "https://www.googleapis.com/youtube/v3/search"
YOUTUBE_API_KEY = os.getenv("YOUTUBE_API_KEY")

async def enrich_track_metadata(track_data: Dict[str, Any]) -> Dict[str, Any]:
    """
    Enrich track metadata by searching iTunes/Apple Music and YouTube APIs.
    """
    enriched_data = track_data.copy()
    
    # Search iTunes/Apple Music first
    itunes_data = await search_itunes(track_data['title'], track_data['artist'])
    if itunes_data:
        enriched_data.update(itunes_data)
    
    # Search YouTube if we don't have a link yet
    if not enriched_data.get('youtube_url') and YOUTUBE_API_KEY:
        youtube_data = await search_youtube(track_data['title'], track_data['artist'])
        if youtube_data:
            enriched_data.update(youtube_data)
    
    return enriched_data

async def search_itunes(title: str, artist: str) -> Optional[Dict[str, Any]]:
    """Search iTunes/Apple Music API for track metadata."""
    try:
        async with httpx.AsyncClient() as client:
            # Construct search query
            search_term = f"{artist} {title}"
            params = {
                'term': search_term,
                'media': 'music',
                'entity': 'song',
                'limit': 1
            }
            
            response = await client.get(ITUNES_API_BASE, params=params)
            response.raise_for_status()
            
            data = response.json()
            if data.get('results'):
                result = data['results'][0]
                
                return {
                    'apple_music_url': result.get('trackViewUrl'),
                    'artwork_url': result.get('artworkUrl100'),
                    'release_year': result.get('releaseDate', '').split('-')[0] if result.get('releaseDate') else None,
                    'genre': result.get('primaryGenreName', ''),
                    'album': result.get('collectionName', ''),
                    'duration': result.get('trackTimeMillis', 0) / 1000 if result.get('trackTimeMillis') else None
                }
    except Exception as e:
        print(f"iTunes search error: {e}")
    
    return None

async def search_youtube(title: str, artist: str) -> Optional[Dict[str, Any]]:
    """Search YouTube API for track video."""
    if not YOUTUBE_API_KEY:
        return None
    
    try:
        async with httpx.AsyncClient() as client:
            # Construct search query
            search_term = f"{artist} {title} official"
            params = {
                'part': 'snippet',
                'q': search_term,
                'type': 'video',
                'maxResults': 1,
                'key': YOUTUBE_API_KEY
            }
            
            response = await client.get(YOUTUBE_API_BASE, params=params)
            response.raise_for_status()
            
            data = response.json()
            if data.get('items'):
                item = data['items'][0]
                video_id = item['id']['videoId']
                
                return {
                    'youtube_url': f"https://www.youtube.com/watch?v={video_id}"
                }
    except Exception as e:
        print(f"YouTube search error: {e}")
    
    return None

def format_duration(seconds: float) -> str:
    """Format duration in seconds to MM:SS format."""
    if not seconds:
        return ""
    
    minutes = int(seconds // 60)
    seconds = int(seconds % 60)
    return f"{minutes:02d}:{seconds:02d}"


# --- Verified lookup (used by folder sync) -------------------------------------------------------
# Many class tracks are DJ edits and remixes that aren't on Apple Music. A plain search then returns
# some other song, so only accept a result whose title and artist really match.

import re
import unicodedata

_GENERIC_VERSION = re.compile(
    r"[\(\[]\s*(original mix|extended mix|extended|original|album version|radio edit|clean|explicit|"
    r"remastered(?: \d{4})?|\d{4} remaster(?:ed)?|official video|official audio)\s*[\)\]]",
    re.IGNORECASE,
)
_FEAT = re.compile(r"[\(\[]?\s*\b(feat\.?|ft\.?|featuring)\s+[^\)\]]*[\)\]]?", re.IGNORECASE)


def _normalize(text: str) -> str:
    text = unicodedata.normalize("NFKD", text or "").encode("ascii", "ignore").decode()
    text = _GENERIC_VERSION.sub(" ", text)
    text = _FEAT.sub(" ", text)
    text = re.sub(r"[^a-z0-9]+", " ", text.lower())
    return " ".join(text.split())


def _artist_names(artist: str):
    parts = re.split(r",|&|\band\b|\bx\b|\bvs\.?\b|\bfeat\.?\b|\bft\.?\b|\bfeaturing\b", artist or "", flags=re.IGNORECASE)
    return [n for n in (_normalize(p) for p in parts) if n]


def is_same_track(title: str, artist: str, found_title: str, found_artist: str) -> bool:
    if not found_title or not found_artist:
        return False
    if _normalize(title) != _normalize(found_title):
        return False
    wanted = _artist_names(artist)
    found = " " + _normalize(found_artist) + " "
    return any(f" {name} " in found for name in wanted)


async def find_itunes_match(title: str, artist: str) -> Optional[Dict[str, Any]]:
    """Apple Music link and artwork, only if the store has this exact song (remix included)."""
    try:
        async with httpx.AsyncClient(timeout=10) as client:
            response = await client.get(ITUNES_API_BASE, params={
                'term': f"{artist} {_normalize(title)}", 'media': 'music', 'entity': 'song', 'limit': 10,
            })
            response.raise_for_status()
            for result in response.json().get('results', []):
                if is_same_track(title, artist, result.get('trackName'), result.get('artistName')):
                    year = (result.get('releaseDate') or '').split('-')[0]
                    return {
                        'apple_music_url': result.get('trackViewUrl'),
                        'artwork_url': result.get('artworkUrl100'),
                        'release_year': int(year) if year.isdigit() else None,
                    }
    except Exception as e:
        print(f"iTunes search error: {e}")
    return None
