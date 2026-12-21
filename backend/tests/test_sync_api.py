import gzip

import pytest
from fastapi.testclient import TestClient

from tests.sample_library import library_xml


@pytest.fixture(scope="module")
def client():
    import main
    import routers.sync as sync

    async def no_lookup(*args, **kwargs):
        return None

    sync.find_itunes_match = no_lookup
    with TestClient(main.app) as c:
        yield c


@pytest.fixture(scope="module")
def admin_headers(client):
    r = client.post("/api/auth/login", json={"email": "admin@example.com", "password": "admin"})
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


@pytest.fixture(scope="module")
def agent_headers(client, admin_headers):
    r = client.post("/api/sync/tokens", json={"name": "Malcolm's PC"}, headers=admin_headers)
    assert r.status_code == 200, r.text
    token = r.json()["token"]
    assert token.startswith("spsync_")
    return {"Authorization": f"Bearer {token}"}


def upload(client, headers, data, name="iTunes Library.xml.gz"):
    return client.post("/api/sync/agent/upload", headers=headers, files={"file": (name, data)})


def test_token_endpoints_need_admin(client):
    assert client.post("/api/sync/tokens", json={}).status_code in (401, 403)
    assert client.get("/api/sync/runs").status_code in (401, 403)


def test_agent_needs_valid_token(client, admin_headers):
    assert client.get("/api/sync/agent/ping", headers={"Authorization": "Bearer spsync_nope"}).status_code == 401
    # An admin login token is not a sync token.
    assert client.get("/api/sync/agent/ping", headers=admin_headers).status_code == 401


def test_full_sync_flow(client, admin_headers, agent_headers):
    assert client.get("/api/sync/agent/ping", headers=agent_headers).json()["playlist_folder"] == "Spin Classes"

    # First upload creates the class playlist only.
    r = upload(client, agent_headers, gzip.compress(library_xml()))
    assert r.status_code == 200, r.text
    [res] = r.json()["playlists"]
    assert res["action"] == "created" and res["tracks"] == 3 and res["class_date_found"]
    assert res["published"] is False  # draft by default
    pid = res["playlist_id"]

    pl = client.get(f"/api/playlists/{pid}", headers=admin_headers).json()
    assert pl["title"] == "2026-12-16 Tue 6pm Climb"
    assert pl["class_date"].startswith("2026-12-16T18:00")
    assert [t["title"] for t in sorted(pl["tracks"], key=lambda t: t["position"])] == [
        "Titanium", "Levels", "Don't Stop Me Now"]

    # Admin edits a track note and the title.
    levels = next(t for t in pl["tracks"] if t["title"] == "Levels")
    client.put(f"/api/tracks/{levels['id']}", headers=admin_headers,
               json={"title": "Levels", "artist": "Avicii", "notes": "SPRINT"})
    client.put(f"/api/playlists/{pid}", headers=admin_headers, json={"title": "Tuesday Climb"})

    # Same file again: nothing changes.
    r = upload(client, agent_headers, gzip.compress(library_xml()))
    assert r.json()["playlists"][0]["action"] == "unchanged"

    # Malcolm reorders, drops one song, adds one.
    changed = library_xml([("2026-12-16 Tue 6pm Climb", "AAAA000000000001", [102, 104, 101])])
    r = upload(client, agent_headers, changed, name="iTunes Library.xml")
    res = r.json()["playlists"][0]
    assert res["action"] == "updated" and res["added"] == 1 and res["removed"] == 1

    pl = client.get(f"/api/playlists/{pid}", headers=admin_headers).json()
    assert pl["title"] == "Tuesday Climb"  # app edit kept
    ordered = sorted(pl["tracks"], key=lambda t: t["position"])
    assert [t["title"] for t in ordered] == ["Levels", "Uptown Funk", "Titanium"]
    assert ordered[0]["notes"] == "SPRINT" and ordered[0]["id"] == levels["id"]

    runs = client.get("/api/sync/runs", headers=admin_headers).json()
    assert runs[0]["status"] == "ok" and "updated" in runs[0]["message"]


def test_deleted_playlist_is_not_recreated(client, admin_headers, agent_headers):
    xml = library_xml([("Sprint mix", "BBBB000000000002", [101])])
    pid = upload(client, agent_headers, xml).json()["playlists"][0]["playlist_id"]
    client.delete(f"/api/playlists/{pid}", headers=admin_headers)
    xml2 = library_xml([("Sprint mix", "BBBB000000000002", [101, 102])])
    res = upload(client, agent_headers, xml2).json()["playlists"][0]
    assert res["action"] == "skipped" and res["reason"] == "deleted in the app"


def test_auto_publish_only_with_known_date(client, agent_headers, monkeypatch):
    monkeypatch.setenv("SYNC_AUTO_PUBLISH", "true")
    xml = library_xml([
        ("2027-01-05 7am Rhythm", "CCCC000000000003", [101]),
        ("Mystery ride", "DDDD000000000004", [102]),
    ])
    res = {p["name"]: p for p in upload(client, agent_headers, xml).json()["playlists"]}
    assert res["2027-01-05 7am Rhythm"]["published"] is True
    assert res["Mystery ride"]["published"] is False


def test_bad_file_is_logged(client, admin_headers, agent_headers):
    r = upload(client, agent_headers, library_xml(folder_name="Other"))
    assert r.status_code == 422
    assert "Spin Classes" in r.json()["detail"]
    assert client.get("/api/sync/runs", headers=admin_headers).json()[0]["status"] == "error"


def test_revoked_token_stops_working(client, admin_headers):
    r = client.post("/api/sync/tokens", json={"name": "old"}, headers=admin_headers).json()
    h = {"Authorization": f"Bearer {r['token']}"}
    assert client.get("/api/sync/agent/ping", headers=h).status_code == 200
    client.delete(f"/api/sync/tokens/{r['id']}", headers=admin_headers)
    assert client.get("/api/sync/agent/ping", headers=h).status_code == 401
    listed = {t["id"]: t for t in client.get("/api/sync/tokens", headers=admin_headers).json()}
    assert listed[r["id"]]["revoked_at"] and "token" not in listed[r["id"]]


def test_text_export_and_xml_export_of_same_playlist(client, admin_headers, agent_headers):
    from tests.sample_library import text_export
    txt = text_export([("Titanium", "David Guetta", 245), ("Levels", "Avicii", 200)])
    r = upload(client, agent_headers, gzip.compress(txt), name="2027-02-01 Mon 6pm Hills.txt.gz")
    res = r.json()["playlists"][0]
    assert res["action"] == "created" and res["tracks"] == 2 and res["class_date_found"]
    pid = res["playlist_id"]
    # The same playlist exported as XML later updates it instead of making a second copy.
    xml = library_xml([("2027-02-01 Mon 6pm Hills", "FFFF000000000006", [101, 102, 103])], include_master=False)
    res = upload(client, agent_headers, xml, name="2027-02-01 Mon 6pm Hills.xml.gz").json()["playlists"][0]
    assert res["action"] == "updated" and res["playlist_id"] == pid and res["added"] == 1
