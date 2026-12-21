# What Malcolm's real playlist exports tell us

_2026-12-20. Based on four sample exports from Malcolm's iTunes library (shared by Jacquie; copies are kept outside the repo)._

| File | Format | Songs | Total length |
|---|---|---|---|
| Equinox 09-15-24.xml | iTunes playlist XML (File > Library > Export Playlist, XML) | 19 | 87 min |
| Equinox 09-15-24.txt | iTunes plain-text export, tab-separated, UTF-16 | 19 | 87 min |
| Equinox 08-31-25 Endurance Hour 4x10.txt | plain text, UTF-16 | 19 | 85 min |
| Equinox 08-12-24 08-04-24 - 3 hills.txt | plain text, ASCII | 19 | 86 min |

## What the data has

- **Play order**: the XML's `Playlists > Playlist Items` list, and the row order in the text files.
- **Song title, artist, length** in every file. Length is milliseconds (`Total Time`) in XML and seconds (`Time`) in text.
- **BPM** on every track, but **only in the XML**. The text export has no BPM column.
- **Explicit** flag (XML only), album, genre, year, and often the record label (iTunes `Work` field, e.g. "Black Book Records").
- **Mix names in the title**: "(Original Mix)", "(Extended Mix)", "(Layton Giordani Extended Remix)", "(Shapes VIP mix)", sometimes nested: "Lioness (Francis Mercier Remix (Extended Mix))".
- **Where the file came from**, from `Location` and `Kind`:
  - "Purchased AAC audio file" in the iTunes folder: bought on the iTunes Store (3 to 4 per class). These are the most likely to be on Apple Music and Spotify.
  - Most tracks are MP3 downloads with DJ-store style genres ("Melodic House & Techno", "Afro House") and numeric store IDs in some file names. These are usually DJ-store purchases; the exact extended or remix version is often not on streaming services.
  - A few come from SoundCloud or old Napster folders.
- **Comments** sometimes hold a link, e.g. a Bandcamp page.
- **Class info is in the playlist name**: studio, date and sometimes the class theme: "Equinox 09-15-24", "Equinox 08-31-25 Endurance Hour 4x10", "Equinox 08-12-24 08-04-24 - 3 hills" (two dates: the class was probably taught twice).

## What the data doesn't have

- **Sections** (warm-up, climb, sprint). Malcolm would add these in the app, or we leave them out.
  - Class structure we can infer instead (confirmed 2026-12-21): in a regular 60-minute class, songs 1-2 are the warm-up, songs 3-12 are the main ride, and the remaining ~7 are backup songs in case a track won't play or Malcolm changes his mind. Backups may not have been played, so start times and class length count only songs 1-12. The round-5 design shows this.
- **Links** to any service. Every link has to be looked up or pasted in.
- **Class time of day** and length of the class itself. The playlists run 85 to 87 minutes, longer than a typical class, so Malcolm may fade songs early or bring spares. To confirm.

## What the current importer gets wrong (tested on Equinox 09-15-24.xml)

> Update: the folder-sync work in PR #5 adds a new importer (`backend/itunes_sync.py`) built on these same files. It reads play order, takes the class date from the playlist name, handles both XML and .txt, and adds Apple Music links only for exact matches. The notes below are about the older upload importer on `main`.

`backend/itunes_parser.py` reads the `Tracks` section and ignores `Playlists`, so:

1. **Order is wrong**: songs come out in library-ID order, every `position` is 0.
2. **Title is generic**: "iTunes Library Import" instead of the playlist name.
3. **Date is wrong**: it uses the export date (2024-10-03), not the class date in the name (2024-09-15).
4. It would import every track in a full library file, not one playlist (PRD I2).

There is no text-file importer yet. It needs to handle UTF-16 and UTF-8 tab-separated files.

## Design and product implications

- Show the **mix name** as its own small label under the title; riders need it to find the right version.
- "Where to find it" needs a **DJ store (paid)** option, and Play must fall back from the rider's service to another streaming service, then a DJ store, then a search.
- Auto-lookup (iTunes Search API) should search on the title **without** the mix name, then flag "radio edit may differ" when only the original is found.
- Prefer the **XML export** (BPM, explicit, play order); accept text as a fallback.
- Parse **studio, date(s) and theme** from the playlist name (PRD Q15, Q19).
