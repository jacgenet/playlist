import pytest
from fastapi.testclient import TestClient


@pytest.fixture(scope="module")
def client():
    import main

    with TestClient(main.app) as c:
        yield c


def login(client, email, password):
    return client.post("/api/auth/login", json={"email": email, "password": password})


def headers_for(client, email, password):
    r = login(client, email, password)
    assert r.status_code == 200, r.text
    return {"Authorization": f"Bearer {r.json()['access_token']}"}


def test_team_endpoints_need_login(client):
    assert client.get("/api/auth/admins").status_code in (401, 403)
    assert client.post("/api/auth/register", json={"email": "x@example.com", "password": "long-enough-1"}).status_code in (401, 403)
    assert client.post("/api/auth/change-password", json={"current_password": "a", "new_password": "b"}).status_code in (401, 403)


def test_add_admin_and_share_playlists(client):
    first = headers_for(client, "admin@example.com", "admin")

    # Too-short passwords are refused.
    r = client.post("/api/auth/register", json={"email": "coach@example.com", "password": "short"}, headers=first)
    assert r.status_code == 400

    r = client.post("/api/auth/register", json={"email": "coach@example.com", "password": "first-pass-123"}, headers=first)
    assert r.status_code == 200, r.text
    assert client.post("/api/auth/register", json={"email": "coach@example.com", "password": "first-pass-123"}, headers=first).status_code == 400

    emails = [a["email"] for a in client.get("/api/auth/admins", headers=first).json()]
    assert "admin@example.com" in emails and "coach@example.com" in emails

    # A playlist made by one admin is visible to, and editable by, the other.
    r = client.post("/api/playlists/", json={"title": "Team class", "class_date": "2026-12-16T18:00:00Z"}, headers=first)
    assert r.status_code == 200, r.text
    pid = r.json()["id"]

    coach = headers_for(client, "coach@example.com", "first-pass-123")
    assert pid in [p["id"] for p in client.get("/api/playlists/", headers=coach).json()]
    r = client.put(f"/api/playlists/{pid}", json={"title": "Team class (edited)"}, headers=coach)
    assert r.status_code == 200 and r.json()["title"] == "Team class (edited)"


def test_change_own_password(client):
    coach = headers_for(client, "coach@example.com", "first-pass-123")

    r = client.post("/api/auth/change-password", json={"current_password": "wrong", "new_password": "new-pass-4567"}, headers=coach)
    assert r.status_code == 400
    r = client.post("/api/auth/change-password", json={"current_password": "first-pass-123", "new_password": "tiny"}, headers=coach)
    assert r.status_code == 400

    r = client.post("/api/auth/change-password", json={"current_password": "first-pass-123", "new_password": "new-pass-4567"}, headers=coach)
    assert r.status_code == 200, r.text
    assert login(client, "coach@example.com", "first-pass-123").status_code == 401
    assert login(client, "coach@example.com", "new-pass-4567").status_code == 200
