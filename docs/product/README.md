# Product docs

Living product documents for the Spin Playlist app. Edit them freely; each one has a changelog at the bottom.

| Doc | Status | What it's for |
|-----|--------|---------------|
| [PRD.md](PRD.md) | Draft v0.3 | What we're building, for whom, and why. The source of truth for scope. |
| user-stories.md | Not started | Stories with acceptance criteria, grouped by epic. Built from PRD section 6. |
| user-flows.md | Not started | Step-by-step flows (import, edit, publish, attendee view) and wireframe sketches. |
| xml-import-spec.md | Not started | The exact XML format(s) we accept and how each field maps to the app. Needs a sample file. |
| [design-inspiration.md](design-inspiration.md) | Research, Dec 2026 | Sites to borrow from for the public playlist page, and design tools/skills for the refresh. |
| decisions.md | Not started | A short log of product decisions and why we made them. |

## Design process

1. **Frame the problem** (PRD sections 1 to 4): problem, goals, personas. *We are here.*
2. **Define scope** (PRD sections 5 to 8): what's in v1, what's later, open questions resolved.
3. **User stories**: break each requirement into stories with acceptance criteria.
4. **Flows and wireframes**: how each story looks on mobile and desktop.
5. **Technical design**: data model and API changes needed versus what exists today.
6. **Build plan**: ordered milestones, ready to hand to Cursor or Claude.
- [import-findings-real-playlists.md](import-findings-real-playlists.md): what Malcolm's real iTunes exports contain and what the importer gets wrong
