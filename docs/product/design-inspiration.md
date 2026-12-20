# Design inspiration and design tools for the Playlist app

_Research, 20 Dec 2026. No code changed._

## Top recommendation

Model the public playlist page on **Peloton's class pages + Spotify's track rows**, with a **link-in-bio** feel on phones: a class header (date, theme, length), then a clean numbered track list where every row is one big tap target that opens the song. Build it with **shadcn/ui** (it fits the app's existing Tailwind + lucide-react setup), and give Claude/Cursor three skills: **Anthropic's frontend-design**, **shadcn's official skill**, and **Vercel's web-design-guidelines** for review.

---

## Part 1: Sites that share lists with links well

| # | Site | Why it works | Borrow for our playlist page |
|---|------|--------------|------------------------------|
| 1 | **Peloton class pages** ([example](https://www.onepeloton.com/classes/cycling/30-min-top-50-ride-3021-robin-arzon-96835dcfeb9e)) | Closest match to us: a public page per spin class with instructor, length, class type, then the playlist. | The class header block (instructor, date, duration, ride type) above the tracks. Treat the page as "a class", not just "a list". |
| 2 | **Spotify web playlists** (open.spotify.com) | The standard for track lists: numbered rows, title over artist, duration on the right, very dense but readable. | Row anatomy: `# · artwork · title / artist · duration`. Whole row is tappable. Big round "play/open" button at the top. |
| 3 | **Apple Music web** (music.apple.com) | Calmer, more editorial: big artwork, generous white space, a short curator's note above the list. | Room for Malcolm/Jacquie's short note about the class theme. Strong typography instead of boxes and shadows. |
| 4 | **setlist.fm** | Lists songs from one event, numbered, with event info (venue, date, tour) and "show more" stats. | Framing a list as "what was played at this event", plus a link to "other classes" and simple stats (most-played songs). |
| 5 | **NTS Radio episode pages** | Bold, high-contrast, almost black-and-white; tracklist sits under the show info with no clutter. | Confident typography and a dark theme that suits a dim spin studio. |
| 6 | **Buy Music Club** (buymusic.club) | Curated lists where every item links out to Bandcamp; minimal, fast, list-first. | A list that is mostly links to elsewhere, so the "open in…" action is the main point of each row. |
| 7 | **Linktree** and link-in-bio pages | Built for phones: one column, huge tap targets, profile at the top, theme colors. People open them from Instagram, the same way class attendees will. | Mobile-first single column, 48px+ rows, a profile header for the instructor, a shareable short URL. (Note: Bento.me, another favourite, is [shutting down in 2026](https://alternativeto.net/news/2025/12/bento-to-shut-down-in-2026-as-linktree-takes-over-and-offers-migration-path).) |
| 8 | **Are.na** | Calm, curated blocks of links; quiet grey UI that lets the content lead. | A browse page of past classes as a grid of cards. |
| 9 | **Mobbin, Playlists screens** ([web](https://mobbin.com/explore/web/screens/playlists), [mobile](https://mobbin.com/explore/mobile/screens/playlists)) | Not a site to copy, but a gallery of real playlist screens from many apps. | Quick reference when deciding layout details. Awwwards also has [playlist page examples](https://www.awwwards.com/inspiration/tracklist). |

### Patterns to borrow (mobile-first)

1. **Class header**: title, date, instructor, length, and an optional one-line note.
2. **One action at the top**: "Open in Spotify" / "Open in Apple Music" plus Share. Sticky on phones.
3. **Track rows**: number, small artwork, title (bold) over artist (muted), duration. Whole row tappable, at least 48px tall.
4. **Spin-specific sections**: optional dividers like Warm-up, Climb, Sprints, Cool-down, and BPM shown as a small tag. No general music site does this, so it is our distinctive touch.
5. **Dark mode by default** or as an option; it reads well in a studio and looks modern.
6. **Good share previews**: an Open Graph image with the class title so links look good in texts and Instagram.
7. **Drop the stat cards** on the public page. The current page shows "Total tracks / Total duration" boxes; fold those into the header line instead ("14 tracks · 52 min").

---

## Part 2: Open design skills and libraries for Claude/Cursor

### Agent skills (free, open)

| Skill | Source / license | What it does | Fit |
|-------|------------------|--------------|-----|
| **frontend-design** (Anthropic) | `anthropics/skills` and the official Claude Code plugin | Pushes Claude away from generic "AI-looking" UI toward distinctive typography, colour and layout. | **Use.** Best for the refresh itself. |
| **shadcn skill** (official) | [ui.shadcn.com/skills](https://ui.shadcn.com/skills), install `npx skills add shadcn/ui`; also an [MCP server](https://ui.shadcn.com/docs/mcp) and a Cursor marketplace entry | Teaches Claude/Cursor the right shadcn components and APIs for your project. Works with Tailwind v3 and v4. | **Use** once shadcn is added. |
| **web-design-guidelines** (Vercel) | `vercel-labs/agent-skills`, MIT | Reviews UI code against 100+ accessibility, performance and UX rules. | **Use** as a review pass after changes. |
| **UI/UX Pro Max** | [nextlevelbuilder/ui-ux-pro-max-skill](https://github.com/nextlevelbuilder/ui-ux-pro-max-skill), MIT, very popular | Searchable library of styles, palettes and font pairings; can generate a small design system. Works in Claude Code and Cursor; supports React + shadcn + Tailwind. Needs Python. | Optional, good for picking a palette and fonts. |
| **AccessLint** | `accesslint/claude-marketplace`, MIT | Contrast and accessibility checks. | Optional. |

Source for the round-up: [Snyk, top Claude skills for UI/UX](https://snyk.io/articles/top-claude-skills-ui-ux-engineers/).

### Component libraries

- **shadcn/ui (recommended)**: free, open source, copy-paste components built on Tailwind + Radix, using lucide icons. The app already uses Tailwind and lucide-react, so it slots in with the least change, and AI tools know it very well.
- Alternatives: **Radix Themes** (ready-styled, less Tailwind), **Mantine** (lots of components, own styling), **HeroUI** (Tailwind-based, more colourful look). These are fine but fit the current code less well.

### How it fits this React app

The frontend is Create React App + Tailwind 3 + lucide-react. CRA is no longer maintained, and shadcn's setup assumes Vite or Next. A sensible order:

1. Move the frontend from CRA to **Vite** (small, mechanical change).
2. Run `shadcn init`, add a theme (colours, font, dark mode).
3. Install the three skills above, then redesign `PublicPlaylist.js` first, using the patterns in Part 1, then the dashboard and editor.
