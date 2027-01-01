import pytest
from fastapi.testclient import TestClient

from song_keys import split_artists, song_slug, artist_slug


def test_split_artists_keeps_duos_and_drops_repeats():
    assert split_artists("Chris Lake, Nathan Nicholson, Sammy Virji") == ["Chris Lake", "Nathan Nicholson", "Sammy Virji"]
    assert split_artists("Gabriel & Dresden") == ["Gabriel & Dresden"]
    assert split_artists("Dom Dolla, Layton Giordani, Dom Dolla & Layton Giordani") == ["Dom Dolla", "Layton Giordani"]
    assert split_artists("CamelPhat Shimza Ft. Julia Church") == ["CamelPhat Shimza", "Julia Church"]
    assert artist_slug("Fred again..") == "fred-again"
    assert song_slug("girl$ (Layton Giordani Extended Remix)", "Dom Dolla") == "girls-layton-giordani-extended-remix--dom-dolla"


@pytest.fixture(scope="module")
def client():
    import main

    with TestClient(main.app) as c:
        yield c


def test_song_and_artist_pages(client):
    r = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "admin"})
    h = {"Authorization": f"Bearer {r.json()['access_token']}"}

    def make_class(title, date, songs, publish=True):
        p = client.post("/api/playlists/", json={"title": title, "class_date": date}, headers=h).json()
        for i, (t, a, d) in enumerate(songs):
            client.post(f"/api/tracks/playlist/{p['id']}", json={"title": t, "artist": a, "duration": d, "position": i + 1}, headers=h)
        if publish:
            client.put(f"/api/playlists/{p['id']}", json={"is_published": True}, headers=h)
        return p["id"]

    blues = ("Summertime Blues (Extended Mix)", "Chris Lake, Nathan Nicholson, Sammy Virji", 329)
    a = make_class("Library test A", "2031-09-15T00:00:00", [("Warm One", "Someone", 100), ("Warm Two", "Someone", 100), blues])
    b = make_class("Library test B", "2031-08-12T00:00:00", [("Sundown (Original Mix)", "Chris Lake", 393)] + [(f"Filler {i}", "Other", 60) for i in range(12)] + [blues])
    make_class("Library test hidden", "2031-10-01T00:00:00", [blues], publish=False)

    tracks = client.get(f"/api/playlists/public/{a}").json()["tracks"]
    t = next(x for x in tracks if x["title"].startswith("Summertime"))
    assert t["song_slug"] == "summertime-blues-extended-mix--chris-lake-nathan-nicholson-sammy-virji"
    assert [x["slug"] for x in t["artists"]] == ["chris-lake", "nathan-nicholson", "sammy-virji"]

    song = client.get(f"/api/library/songs/{t['song_slug']}").json()
    assert len(song["plays"]) == 2  # the unpublished class doesn't count
    assert song["plays"][0]["playlist_id"] == a and song["plays"][0]["number"] == 3
    assert song["plays"][0]["section"] == "ride" and song["plays"][0]["start"] == 200
    assert song["plays"][1]["section"] == "backup" and song["plays"][1]["start"] is None
    assert [m["title"] for m in song["more_by_artist"]] == ["Sundown (Original Mix)"]

    artist = client.get("/api/library/artists/chris-lake").json()
    assert artist["name"] == "Chris Lake"
    assert {s["title"] for s in artist["songs"]} == {"Summertime Blues (Extended Mix)", "Sundown (Original Mix)"}
    assert [c["playlist_id"] for c in artist["classes"]] == [a, b]
    assert artist["classes"][1]["song_count"] == 2

    assert client.get("/api/library/songs/nope--nobody").status_code == 404
    assert client.get("/api/library/artists/nobody-at-all").status_code == 404
