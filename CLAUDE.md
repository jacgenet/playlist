# CLAUDE.md

Guidance for Claude (and other AI coding tools) working in this repo.

## What this is

Spinning Ninja: a public site where spin-class riders find each class's playlist and open songs in their music app. The instructor's iTunes playlists reach the app by manual upload or by the SpinSync agent on his Windows PC.

The PRD at `docs/product/PRD.md` is the source of truth for requirements and decisions. Update it (body + changelog line) when a decision changes.

## Layout

- `backend/`: FastAPI app (`main.py`), SQLAlchemy models (`models.py`), routers in `backend/routers/` (auth, playlists, tracks, calendar, sync), iTunes parsers (`itunes_parser.py`, `xml_parser.py`, `itunes_sync.py`), link lookup (`metadata_enrichment.py`), JWT auth (`auth.py`), tests in `backend/tests/`.
- `src/`: React + Tailwind. Public rider pages: `components/Homepage.js`, `components/PublicPlaylist.js`, helpers in `components/rider/`. Admin screens under `/admin` (`Dashboard.js`, `PlaylistEditor.js`, `Calendar.js`, `FolderSync.js`); login at `/login`.
- `sync-agent/windows/`: SpinSync PowerShell agent and double-click installer. See `sync-agent/README.md`.
- `docs/product/`: PRD, design research, import findings. `docs/design/landing-options/`: design rounds and canvas sources.

## Run locally

- Backend: `python -m venv .venv && . .venv/bin/activate && pip install -r requirements.txt`, then `cd backend && uvicorn main:app --reload` (port 8000). Uses SQLite locally when `DATABASE_URL` isn't set.
- Frontend: `npm install && npm start` (port 3000).
- Tests: `cd backend && pytest`.

## Deploy

Railway deploys `main` automatically. Env vars: `DATABASE_URL`, `SECRET_KEY` (or `JWT_SECRET_KEY`), `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `CORS_ORIGINS`, plus sync settings `SYNC_PLAYLIST_FOLDER` (default "Spin Classes"), `SYNC_AUTO_PUBLISH` (default false), `CLASS_TIMEZONE` (default UTC). See `RAILWAY_DEPLOYMENT.md`.

## Rules

- This repo is public. Don't commit real playlist exports, secrets or personal details.
- Work on a branch and open a PR; Railway deploys whatever lands on `main`.
- Design: follow the approved "Swiss grid" look (International style): white page, Inter Tight, a 12-column grid, thin rules instead of boxes, ink `#16161A`, one accent, crimson `#D91E2A`. Calm on first load.
- Class sections come from play position: 1-2 warm-up, 3-12 ride, 13+ backups.
- Many tracks exist only on DJ stores or SoundCloud. Only show a service link when there's a real match; only auto-add a link on an exact title + artist match.
