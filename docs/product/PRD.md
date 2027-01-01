# Spin Playlist App: Product Requirements Document

**Status:** Draft v0.4.5 · **Owner:** Jacquie · **Last updated:** 2027-01-01

> This is a living document. Items marked **[OPEN]** are questions still to decide; see section 10.
> Items marked **[BUILT]**, **[PARTIAL]** or **[TODO]** show where the current code stands.

---

## 0. Current focus

Two priorities lead the next round of work. Everything else in this PRD supports or follows them.

1. **Design refresh** (section 6.6): update the look and feel of the public site and admin screens.
2. **Auto-publish from Malcolm's folder** (section 6.7): a background worker picks up new XML files from Malcolm's folder and publishes them in the app without manual uploading.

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
- Rider accounts, comments, likes or follows. No favoriting songs or classes for now (decided 2026-12-20).
- Playing music inside the app (we link out to Apple Music, Spotify, YouTube).
- Building playlists from scratch inside the app as the main workflow (manual add/edit is a fallback, not the core).
- Native mobile apps.

## 4. Users

### Admin: the instructor (me)
- Builds playlists in a music app (**[OPEN] Q1:** Apple Music / iTunes? Rekordbox? Spotify?), exports XML.
- Uploads weekly or more, usually on a laptop, sometimes the night before or right after class.
- Wants to add class context: date and time, class type or theme, a short note, and per-song cues (for example "climb", "sprint", "recovery").

### Malcolm: team member
- The other person on the team. The source playlists live in the iTunes folder on Malcolm's computer, which is probably a Windows PC (to confirm).
- Has his own admin login. Sets up and looks after the connection between the iTunes folder and the app (installs the sync agent, checks sync status).
- Role in the app still to define (**[OPEN] Q21**).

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
| Public homepage / list | **[BUILT]** | `/` is public: lists published playlists from all admins, newest first, via `/api/playlists/public`. Admin pages moved under `/admin`, with a small "Admin sign in" link on the homepage. |
| Calendar view | **[BUILT]** | Admin calendar of playlists by class date. |
| Search | **[TODO]** | No search for riders. |
| Import log | **[TODO]** | Import errors are returned once and not stored. |

## 6. Requirements

Priority: **P0** = must have for v1 launch, **P1** = should have soon after, **P2** = later.

### 6.1 Admin access
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| A1 | Only invited team members can sign in (me and Malcolm). Public sign-up is disabled; the first admin is created at startup and only a signed-in admin can create another, from the admin **Team** page (`/admin/team`). Every admin sees and edits every playlist (shared team, not per-admin lists). | P0 | Built (Dec 2026) |
| A2 | Sign-in stays active for a reasonable time (for example 7 days) so I'm not logging in every class. | P1 | **[OPEN] Q6** |
| A3 | Password reset path that doesn't need a developer. | P2 | Partial: a signed-in admin can change their own password on the Team page; no reset for a forgotten password yet. |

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
| R1 | Public home page lists published playlists, newest first, no login needed. | P0 | Built (Dec 2026) |
| R2 | Playlist page: class info, my copy, track list with artist, duration, and links to listen. Mobile first. | P0 | Built |
| R3 | Find a class fast: filter by date or class type, and search by song or artist across all playlists. | P1 | TODO |
| R4 | "Open in" buttons for Apple Music, Spotify and YouTube, shown only when a link exists. | P0 | Partial (no Spotify lookup) |
| R5 | Optional "save whole playlist to Spotify / Apple Music" link. | P2 | **[OPEN] Q4** |
| R6 | About section: who I am, where and when I teach. | P1 | **[OPEN] Q5** |

### 6.6 Design refresh (priority)
| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| D1 | A visual direction for the site: name, logo or wordmark, colors, type, photo style. | P0 | Chosen (Dec 2026): "Round 3" in `docs/design/landing-options/round-3/`. Bricolage Grotesque headings, off-white page, cobalt `#2340E8` as a light see-through tint for the featured class and week list, pastel tints per class type. Logo and photo style still open. |
| D2 | Redesigned public pages: home / playlist list and single playlist page, mobile first. | P0 | **[OPEN] Q12** |
| D3 | Redesigned admin screens (dashboard, editor, calendar) to match, with less clutter. | P1 | **[OPEN] Q12** |
| D4 | Design reference: 2 to 3 sites or apps you like the look of. | P0 | **[OPEN] Q11** |
| D5 | Mockups reviewed and approved before code changes. | P0 | Done for the landing page (Jacquie and Malcolm, 2026-12-20) |

### 6.7 Auto-publish worker (priority)
Goal: when a new playlist XML file lands in Malcolm's folder, it shows up in the app without me uploading it.

| ID | Requirement | Priority | Status |
|----|-------------|----------|--------|
| W1 | Watch the iTunes folder on Malcolm's PC for new or changed playlist XML (the `iTunes Library.xml` that iTunes for Windows can share, or exported playlist files). | P0 | **[OPEN] Q18** |
| W1a | Because the folder is on Malcolm's own computer, a small sync agent runs there (Windows first, started automatically at login) and sends changes to the app's API on Railway. The Railway server can't reach the PC directly. | P0 | TODO |
| W1b | The agent signs in with its own API token (not anyone's password). Malcolm creates the token from an admin "Folder connection" page, which also shows last sync time and recent imports; any admin can revoke it. | P0 | TODO |
| W1c | Only selected playlists are published, for example those in a "Spin Classes" folder in the Music app, not my whole library. | P0 | **[OPEN] Q19** |
| W2 | Import each new file using the same parser as manual upload (section 6.2). | P0 | TODO |
| W3 | Don't import the same file twice; a changed file updates its existing playlist without losing my edits. | P0 | TODO |
| W4 | Match each file to a class date and time (from the file name, the XML, or the folder structure). | P0 | **[OPEN] Q15** |
| W5 | Publish rule: publish straight away, or save as a draft for me to review first. | P0 | **[OPEN] Q16** |
| W6 | Tell me what happened: success or failure, with errors (email, or a status list in the admin). | P1 | **[OPEN] Q17** |
| W7 | If the PC is asleep or offline, changes sync the next time it's on; nothing is lost. | P1 | TODO |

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

| Q11 | For the design refresh: what feels wrong today, and are there 2 to 3 sites or apps whose look you like? | Sets the visual direction. |
| Q12 | Which screens matter most for the redesign: the public pages riders see, the admin screens, or both? | Order of design work. |
| Q13 | ~~Where is Malcolm's folder?~~ **Answered:** an iTunes folder on Malcolm's local machine. So the worker runs on that computer and pushes to the app. | Decided the worker design (W1a). |
| Q18 | On Malcolm's PC, is "Share iTunes Library XML with other applications" turned on in iTunes (Edit > Preferences > Advanced), or does he export playlists by hand (File > Library > Export Playlist)? | Which file the agent watches. |
| Q19 | How do we tell class playlists apart from the rest of the library: a playlist folder, a naming pattern (like "2026-12-16 Tue 6pm"), or something else? | Which playlists get published. |
| Q20 | ~~Who is Malcolm?~~ **Answered:** the other person on the team; the agent runs on Malcolm's own computer. Is that computer usually on, and is Malcolm comfortable installing a small background app? | Install and offline handling. |
| Q21 | ~~Malcolm's role?~~ **Answered:** Malcolm gets an admin login and sets up the folder connection. Still to confirm: is his computer a Windows PC, and which Windows version? | A1, W1a. |
| Q14 | How often do new files arrive, and how fast should they appear (minutes, or same day is fine)? | Polling interval and cost. |
| Q15 | How do we know which class a file is for? Is the date or time in the file name, inside the XML, or in a folder name? | Matching files to classes. |
| Q16 | Should auto-imported playlists go live immediately, or wait as drafts until you approve them? | Publish rule. |
| Q17 | How do you want to hear about imports and errors? | Notifications. |

## 11. Milestones (proposed)
1. **M0: Make it safe.** Close open registration, fix public homepage listing. *(small)*
2. **M1: Auto-publish worker.** Import spec from a sample of Malcolm's files, folder connection, sync agent on Malcolm's PC, draft-or-publish rule, import status.
3. **M1b: Design refresh.** Visual direction, mockups, then restyle public pages followed by admin.
4. **M2: Rider polish.** Readable URLs, link previews, search and filters, Spotify links.
5. **M3: Nice to have.** Import history, QR codes, duplicate playlist, analytics.

## Changelog
- **v0.4.5 (2027-01-01):** Rider pages restyled in the approved "Swiss grid" look (International style), replacing Round 3: white page, Inter Tight, 12-column grid with class info on the left and songs on the right, thin rules instead of tinted boxes, and Malcolm's brand crimson `#D91E2A` as the one accent. Dates in the strip are text links. The song list drops the artwork, BPM and where-to-find columns (BPM and links stay on the song page) (D1, D2).
- **v0.4.4 (2027-01-01):** Song pages (`/songs/:slug`) and artist pages (`/artists/:slug`) built from the approved design: every published class a song or artist appears in, with its place in the class. Song titles and artist names in the class table link to them. Header: larger logo, search centred, Newsletter before About Malcolm. An International-style restyle is being explored on the design canvas (round 2).
- **v0.4.3 (2027-01-01):** Site structure set: three sections, Playlists (landing page), About Malcolm, Newsletter, with header links to the last two to keep clicks down. The landing page opens on the newest class; older classes are reached from a date strip with a "Jump to" month picker (option C, chosen over a calendar or date-list side rail). Search (typo-tolerant, dates, songs, artists) and new song and artist pages are approved designs, not yet built. About and Newsletter are placeholder pages for now.
- **v0.4.2 (2026-12-31):** The site is live at https://www.spinningninja.com (DNS at GoDaddy; the bare domain forwards to www because GoDaddy can't point a root domain at Railway). SpinSync installer now defaults to the www address.
- **v0.4.1 (2026-12-22):** Admin Team page: list admins, add an admin (for Malcolm's login), change your own password (min 10 characters). Playlists are shared by the whole team instead of filtered to their creator (A1, A3).
- **v0.4 (2026-12-20):** Landing page design chosen: option C's songs-first schedule layout with C2's bold type, in C's colors with soft tints (D1, D5).
- **v0.3.1 (2026-12-21):** Public site no longer gated by login: homepage and playlist pages are open to riders; admin screens moved under `/admin` (R1 built).
- **v0.3 (2026-12-20):** Added Malcolm (team member, admin, owns the folder connection) to personas; two admin accounts. Malcolm's folder is a local iTunes folder, so the worker becomes a small sync agent on Malcolm's computer (likely Windows) that pushes to the app (W1a to W1c, W7). New questions Q18 to Q21.
- **v0.2 (2026-12-20):** Added current focus: design refresh (6.6) and auto-publish worker for Malcolm's folder (6.7). New questions Q11 to Q17. Reordered milestones.
- **v0.1 (2026-12-20):** First draft. Merged the two earlier PRDs, added current build status from the repo, open questions.
