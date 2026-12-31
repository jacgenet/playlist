# Folder sync (SpinSync)

Gets class playlists from the iTunes library on Malcolm's computer into the app without anyone
uploading files. PRD section 6.7 (W1 to W7).

The app runs on Railway and can't reach Malcolm's PC, so a small agent on the PC pushes to the API.

```
Malcolm's PC                                   Railway
iTunes Library.xml ─┐                          POST /api/sync/agent/upload  (sync token)
Music\Spin Class    ├─ SpinSync.ps1 ── gzip ──▶   parse plist (streaming)
  Exports\*.xml/txt┘   every 60s, only            pick playlists under "Spin Classes"
                        when contents change       create / update playlists, log the run
                                                   add Apple Music links (exact matches only)
```

## Agent (`windows/`)

- `SpinSync.ps1`: the agent. Plain Windows PowerShell 5.1, nothing to install. Checks the library XML
  and the exports folder every 60 seconds, waits until a file has stopped changing, and uploads it
  gzipped when its SHA-256 differs from the last upload. Network or server errors are retried on the
  next pass, so changes made while offline go up later (W7). A file the app rejects (for example no
  "Spin Classes" folder) isn't resent until it changes. Pings the app every 30 minutes so the admin
  page shows "last seen". Settings: `%LOCALAPPDATA%\SpinSync\config.json`; log: `sync.log`.
- `Install SpinSync.cmd` / `Install-SpinSync.ps1`: asks for the token, checks it against the app,
  copies the agent to `%LOCALAPPDATA%\SpinSync`, and registers a "SpinSync" scheduled task that starts
  at sign-in (falls back to a Startup-folder shortcut if the PC blocks scheduled tasks). No admin rights.
- `Uninstall SpinSync.cmd`: removes the task, shortcut and settings.
- `README.txt`: setup steps written for Malcolm.

The app address is `$DefaultServerUrl` at the top of `Install-SpinSync.ps1`: `https://www.spinningninja.com`.
Keep the `www`: the bare `spinningninja.com` is a GoDaddy forward to www, and uploads don't follow
redirects. The old Railway address (`playlist-production-3535.up.railway.app`) still works too.
An agent that's already installed keeps the address it was installed with; to change it, run the
installer again or edit `ServerUrl` in `%LOCALAPPDATA%\SpinSync\config.json`.

To hand it to Malcolm: zip the `windows` folder and send it along with a token from the admin
"Folder sync" page.

## API (`backend/routers/sync.py`)

| Endpoint | Auth | Purpose |
|---|---|---|
| `POST /api/sync/tokens` | admin | Create a token (returned once; only its SHA-256 is stored) |
| `GET /api/sync/tokens` | admin | List tokens with last seen time |
| `DELETE /api/sync/tokens/{id}` | admin | Revoke |
| `GET /api/sync/settings` | admin | Folder name and publish rule |
| `GET /api/sync/runs` | admin | Recent uploads and per-playlist results |
| `GET /api/sync/agent/ping` | sync token | Check token, update last seen |
| `POST /api/sync/agent/upload` | sync token | Multipart `file`: library or exported playlist XML, gzip optional |

## Import rules (`backend/itunes_sync.py`)

- **File types:** the library XML, an exported playlist as XML (keeps BPM), or an exported playlist as
  Text (tab-separated, usually UTF-16; no BPM, and the file name is the playlist name). Malcolm's real
  exports (`Equinox 09-15-24`, `Equinox 08-31-25 Endurance Hour 4x10`, ...) all import cleanly.
- **Which playlists (W1c / Q19):** from a full library, only playlists anywhere under the playlist
  folder named `SYNC_PLAYLIST_FOLDER` (default `Spin Classes`). From an exported playlist file, every
  playlist in it. Smart playlists count. Built-in lists (Music, Podcasts...) never do.
- **Same playlist, not a new one (W3):** keyed by iTunes "Playlist Persistent ID". Unchanged playlists
  are skipped by content hash. A changed playlist keeps the app's title, description, class date and
  publish state; tracks are matched by title + artist so notes, BPM and links edited in the app survive;
  new tracks are added and removed ones deleted. A playlist deleted in the app is not re-created.
  Text exports have no ID, so they're matched by playlist name; an XML and a text export of the same
  playlist update one app playlist.
- **Music links:** many class tracks are DJ edits that exist only on paid DJ stores, so an Apple Music
  link and artwork are added only when the store has a song whose title (remix name included) and
  artist really match. No YouTube guessing for synced tracks.
- **Class date (W4 / Q15):** parsed from the playlist name (US month-day order; first date wins),
  e.g. `Equinox 09-15-24`, `2026-12-16 Tue 6pm Climb`,
  `12/16/2026 6:30 PM`, `12.16.26`, `2026_12_16 18:15`. Times are read in `CLASS_TIMEZONE`
  (default `UTC`; set it to e.g. `America/Los_Angeles`). No date found: the sync time is used and the
  playlist stays a draft.
- **Publish rule (W5 / Q16):** drafts by default. `SYNC_AUTO_PUBLISH=true` publishes new playlists
  straight away, but only when a date was found in the name.
- **Status (W6 / Q17):** each upload is logged and shown on the admin "Folder sync" page. No email yet.

New tables (`sync_tokens`, `synced_playlists`, `sync_runs`) are created by `create_all` at startup;
no existing tables change.

## Tests

```
cd backend && python -m pytest tests
```
