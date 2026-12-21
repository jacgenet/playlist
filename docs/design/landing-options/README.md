# Landing page options (Dec 2026)

Three directions for the public landing page at spinningninja.com. All three are public (no login), mobile first, and built from the patterns in `docs/product/` design research (class header, big tap rows, search by song).

Live, zoomable previews are on the Design canvas "Spinning Ninja landing page options" (claude.ai artifact). Each option has a phone and a desktop version. `phone.png` and `desktop.png` are snapshots.

| Option | Feel | Borrowed from | Best if |
|---|---|---|---|
| **A · Night Ride** | Dark, bold condensed type, lime accent. Latest ride up top with its first songs and section dividers (Warm-up, Climb), then past rides and search. | Peloton class pages, NTS Radio, Spotify rows | You want it to feel like the studio and lead with "tonight's" playlist. |
| **B · Ride Card** | Link-in-bio. Malcolm's photo, one line, big buttons for this week's classes, then "All past classes" and "What was that song?". Bright yellow (swappable). | Linktree | Riders mostly arrive from Instagram or a QR code and just want this week's class. |
| **C · Class Schedule** | Light and editorial. Search first, a week strip to pick the day, one class card with its songs, then recent classes with type tags. | Apple Music, setlist.fm | Riders remember the class by day and time, and you want the archive to grow tidy. |

Class names, times and songs are sample content.

The `.dc.html` files are the Design canvas sources (they need the canvas runtime to render). Once an option is picked, it will be rebuilt in the React app (`src/components/Homepage.js`).

![Phone versions](phone.png)

![Desktop versions](desktop.png)
