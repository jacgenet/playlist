# Spin Playlist App: Product Requirements Document

**Status:** Draft v0.1 · **Owner:** Jacquie · **Last updated:** 2026-12-20

> This is a living document. Items marked **[OPEN]** are questions still to decide; see section 10.
> Items marked **[BUILT]**, **[PARTIAL]** or **[TODO]** show where the current code stands.

---

## 1. Problem

I teach spin classes several times a week at a gym in San Francisco. I put real effort into each class playlist, and riders often ask "what was that song?" Today there is no easy way to share the playlist after (or before) class. Sharing by screenshot or text is slow, looks messy, and doesn't let people listen to the songs.

## 2. Vision

A simple, good-looking website where I can turn a playlist export into a public page in a few minutes, and where my riders can find any class's playlist on their phone and open the songs in their music app.

## 3. Goals and non-goals

### Goals (v1)
1. **Fast publishing:** go from an exported XML file to a live public page in under 5 minutes, including edits.
2. **Easy for riders:** a rider can find the playlist for "Tuesday's 6pm class" on their phone in under 30 seconds, with no account.
3. **Reliable imports:** at least 95% of my real export files import with no manual fixes to track title and artist.
4. **Feels like mine:** my name, my class copy, and a look that fits a spin brand.

### Non-goals (v1)
- Other instructors signing up or managing their own playlists.
- Rider accounts, comments, likes or follows.
- Playing music inside the app (we link out to Apple Music, Spotify, YouTube).
- Building playlists from scratch inside the app as the main workflow (manual add/edit is a fallback, not the core).
- Native mobile apps.

## 4. Users

### Admin: the instructor (me)
- Builds playlists in a music app (**[OPEN] Q1:** Apple Music / iTunes? Rekordbox? Spotify?), exports XML.
- Uploads weekly or more, usually on a laptop, sometimes the night before or right after class.
- Wants to add class context: date and time, class type or theme, a short note, and per-song cues (for example "climb", "sprint", "recovery").

### Rider: class attendee
- Mostly on a phone, often right after class while still at the gym.
- Remembers the class by day and time, or by a song they liked.
- Wants to tap a song and open it in their own music app.

### Visitor: anyone online
- Finds the site from a link or search. Browses past playlists to get a feel for the class.

## 5. What exists today (as of Dec 2026)

The repo already has a working first version. This PRD builds on it rather than starting over.

| Area | Status | Notes |
|------|--------|-------|
| Backend | **[BUILT]** | FastAPI (Python), SQLAlchemy. Postgres on Railway, SQLite locally. |
| Frontend | **[BUILT]** | React + Tailwind. Pages: Login, Dashboard, Calendar, Playlist editor, Public playlist, Homepage. |
| Admin login | **[PARTIAL]** | JWT email/password login works. The `/api/auth/register` endpoint is still open to anyone, which lets a stranger create an admin account. Must be closed. |
| XML import | **[PARTIAL]** | Accepts generic XML (`<track>`/`<song>` elements) and iTunes Library XML. Imports straight into a new playlist with no preview step. For iTunes library files it appears to import library tracks rather than one chosen playlist. |
| Metadata enrichment | **[BUILT]** | Looks up Apple Music links and artwork through the iTunes Search API; YouTube links if an API key is set. No Spotify lookup. |
| Playlist editing | **[BUILT]** | Edit title, description, class date; add, edit, delete and reorder tracks; per-track notes and BPM. |
| Publish / unpublish | **[BUILT]** | `is_published` flag. |
| Public playlist page | **[BUILT]** | `/public/playlist/:id` shows tracks, BPM, links, share button. URL uses a numeric id, not a readable slug. |
| Public homepage / list | **[PARTIAL]** | The homepage calls an admin-only endpoint, so logged-out visitors likely can't see the list of published playlists. |
| Calendar view | **[BUILT]** | Admin calendar of playlists by class date. |
| Search | **[TODO]** | No search for riders. |
| Import log | **[TODO]** | Import errors are returned once and not stored. |

## 6. Requirements

Priority: **P0** = must have for v1 launch, **P1** = should have soon after, **P2** = later.

### 6.1 Admin access
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| A1 | Only I can sign in as admin. Public sign-up is disabled; the first admin is created by a one-time setup step. | P0 | TODO |
| A2 | Sign-in stays active for a reasonable time (for example 7 days) so I'm not logging in every class. | P1 | **[OPEN] Q6** |
| A3 | Password reset path that doesn't need a developer. | P2 | TODO |

### 6.2 Import
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| I1 | Upload an XML export from my music app, by file picker or drag and drop. | P0 | Built |
| I2 | If the file holds many playlists (for example an iTunes library export), choose which playlist to import. | P0 | TODO |
| I3 | See a **preview** of parsed tracks (title, artist, duration, BPM) before saving, with any rows that failed. | P0 | TODO |
| I4 | Required per track: title and artist. Clear, human-readable error messages for anything missing. | P0 | Partial |
| I5 | Re-import a corrected file into an existing playlist without losing my notes and cues. | P1 | TODO |
| I6 | Keep a simple import history: when, which file, how many tracks, any errors. | P2 | TODO |

### 6.3 Playlist editing
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| E1 | Edit playlist title, class date and time, class type, and description / class copy. | P0 | Partial (no class type) |
| E2 | Edit any track field; add, remove and reorder tracks. | P0 | Built |
| E3 | Per-track instructor cue (free text plus optional tag like Climb, Sprint, Recovery, Warm-up, Cool-down). | P1 | Partial (notes only) |
| E4 | Fix or add music links per track when the automatic lookup is wrong. | P0 | **[OPEN] Q4** |
| E5 | Duplicate a past playlist as a starting point. | P2 | TODO |

### 6.4 Publishing and sharing
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| P1 | Publish and unpublish a playlist. Unpublished playlists are never visible publicly. | P0 | Built |
| P2 | Readable, stable public URL, for example `/p/2026-12-16-tuesday-6pm-climb`. Old numeric links keep working. | P1 | TODO |
| P3 | One-tap share on mobile (native share sheet) and copy link on desktop. | P0 | Built |
| P4 | Link previews look good when pasted into iMessage, Instagram, WhatsApp (title, date, artwork). | P1 | TODO |
| P5 | QR code for a playlist, to show at the gym or on a slide. | P2 | **[OPEN] Q7** |

### 6.5 Rider experience (public)
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| R1 | Public home page lists published playlists, newest first, no login needed. | P0 | Partial (bug) |
| R2 | Playlist page: class info, my copy, track list with artist, duration, and links to listen. Mobile first. | P0 | Built |
| R3 | Find a class fast: filter by date or class type, and search by song or artist across all playlists. | P1 | TODO |
| R4 | "Open in" buttons for Apple Music, Spotify and YouTube, shown only when a link exists. | P0 | Partial (no Spotify lookup) |
| R5 | Optional "save whole playlist to Spotify / Apple Music" link. | P2 | **[OPEN] Q4** |
| R6 | About section: who I am, where and when I teach. | P1 | **[OPEN] Q5** |

## 7. Non-functional requirements
- **Mobile performance:** public playlist page loads in under 2 seconds on 4G.
- **Security:** admin endpoints require login; no debug or setup endpoints exposed in production; secrets only in environment variables.
- **Reliability:** nightly database backup on Railway; a failed enrichment lookup never blocks an import.
- **Accessibility:** readable contrast, tappable targets at least 44px, works with screen readers.
- **Cost:** stays within a hobby budget (**[OPEN] Q8**).

## 8. Tech stack
- Backend: Python, FastAPI, SQLAlchemy, PostgreSQL (Railway). SQLite for local dev.
- Frontend: React, Tailwind CSS.
- Hosting: Railway (backend, database, and the built frontend).
- External: iTunes Search API (free), YouTube Data API (key needed), Spotify Web API (**P1**, needs a free developer app).
- Dev tooling: Cursor and Claude Code.

## 9. Success metrics
| Metric | Target | How we measure |
|--------|--------|----------------|
| Time from export to published page | < 5 min | Self-timed for the first 5 classes |
| Clean imports | ≥ 95% | Import history (I6) |
| Rider views per playlist | ≥ 10 in the first month | Simple page view count (**[OPEN] Q9**) |
| I actually use it | Every class for 4 weeks straight | Count of published playlists |

## 10. Open questions
We'll go through these together; answers move into the sections above.

| # | Question | Why it matters |
|---|----------|----------------|
| Q1 | Which app do you build playlists in and export XML from? Can you share a sample export? | Decides the import spec and whether we need the "pick a playlist" step. |
| Q2 | What does a rider need most: the song list right after class, or browsing older classes? | Sets the home page layout. |
| Q3 | Do your classes have types or themes (for example Rhythm, Climb, Endurance) or fixed weekly slots? | Drives the class type field, filters and URLs. |
| Q4 | Which music services do your riders mostly use? Do you keep a matching Spotify or Apple Music playlist you could link? | Decides which links to prioritize and whether R5 is easy. |
| Q5 | Should the site name the gym, or just be your personal brand? Any name or domain in mind? | Branding, about page, legal comfort with the gym. |
| Q6 | How do you want to sign in: email and password is fine, or something like a magic link? | Auth work. |
| Q7 | Would a QR code at the gym be useful? | Scope for P5. |
| Q8 | What monthly hosting cost is acceptable? | Railway plan choice. |
| Q9 | Do you want view counts or analytics, and is privacy-friendly analytics OK? | Metrics and tooling. |
| Q10 | Do you want per-song cues (climb, sprint, BPM targets) visible to riders, or private to you? | Whether cues are public or admin-only. |

## 11. Milestones (proposed)
1. **M0: Make it safe.** Close open registration, fix public homepage listing. *(small)*
2. **M1: Import you can trust.** Sample-file based import spec, choose playlist from library, preview before save.
3. **M2: Rider polish.** Readable URLs, link previews, search and filters, Spotify links.
4. **M3: Nice to have.** Import history, QR codes, duplicate playlist, analytics.

## Changelog
- **v0.1 (2026-12-20):** First draft. Merged the two earlier PRDs, added current build status from the repo, open questions.
