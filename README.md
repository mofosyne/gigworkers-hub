# gigworkers-hub

Concept for a gig-worker-focused help landing page, inspired by [Ask Izzy](https://askizzy.org.au).

## Idea

Gig workers (delivery riders, rideshare drivers, etc.) carry a small physical item with a QR code on it — a
reflective tag on a backpack, a lanyard card, a sticker. Scanning it opens a landing page that asks a few
short questions and points the worker at relevant help: pay and conditions, safety, injury, insurance,
legal, union/advocacy, crisis lines.

Related: [gigworkers.org.au](https://gigworkers.org.au).

Status: concept. The final landing location (domain/path) is not decided yet.

## Why now

The [Help Ask Izzy](https://www.helpaskizzy.org.au/) campaign says the Federal Government has withdrawn
about $2 million a year of Ask Izzy's funding, and warns the directory will become less current and
reliable without it. A small, self-maintained, gig-worker-specific page doesn't depend on that.

## Open questions (from discussion, Nov 2026)

- **Listings vs hub-specific content.** Andrew's view: more important to have something particular to the
  hub than a listings thing. Decide what the landing page leads with — hub content first, with the
  question-driven listings as one section, is one option.
- **What goes on it, concretely.** Needs a short written answer to "what's on the landing page" that
  someone outside the project can follow.
- **Unions.** Transport Workers Union (TWU) is agreed to be included. Present it as the answer to "who is
  the closest relevant union for my work", not as a general endorsement.

## Rules

- **The printed QR encodes a stable short URL we control, which redirects.** Tags can't be recalled once
  distributed, but a redirect target can change. Never print a QR pointing straight at a hosting URL.
- The physical carrier varies (reflective tag, lanyard, sticker). Nothing in the site should assume one.

## Approach (borrowed from Ask Izzy)

Ask Izzy ([source](https://github.com/ask-izzy/ask-izzy), GPL-3.0) is a Next.js app. Its service data is
not in the repo — the browser queries Infoxchange's paid Service Directory (ISS) API at runtime
(`src/iss/client.ts`, `src/iss/serviceSearch.ts`). The part worth copying is how the question flow works:

- Each category is data: a base search query plus an ordered list of questions
  (`src/constants/categories.tsx`).
- Each question is a small object whose answers map to query changes, e.g. `SleepTonight` answer "No"
  applies housing-crisis changes (`src/constants/personalisation-pages/SleepTonight.ts`).
- Base query + each answer's changes are merged into one search (`src/iss/searchQueryBuilder.ts`).
- Answers live in browser session/local storage, not on a server (`src/storage.ts`).

(Paths as of ask-izzy commit `2ebcceea`, 2026-10-29.)

For this project, without an ISS key, the plan is the same shape with no backend:

1. Static site.
2. Questions defined as data.
3. Services as hand-curated recfiles in this repo's `data/` — the data is in the repo, unlike Ask Izzy,
   which depends on an external paid API.
4. Answers narrow a filter over that file — one-directional: answers → filter → results.

## Location matters

Gig work is location-based, so "what's near me right now" is a core question, not an extra. Ask Izzy also
asks for location in most category flows (`src/constants/personalisation-pages/Location.ts`). Here:

- Use the browser's geolocation **on the device only**: sort and filter nearby entries client-side, never
  send the position anywhere. Fall back to picking a suburb.
- Nearby-type answers: closest toilet, rest/shelter spot, bike repair or e-bike shop, the Hub itself.
- National answers (unions, legal help, crisis lines) don't need location and should show regardless.

## Ideas to borrow from gig-workers-hub-map

[gig-workers-hub-map](https://github.com/mofosyne/gig-workers-hub-map) (commit `b1dc8a9`) is a separate,
independent concept: a static community map for the [Gig Workers' Hub](https://gigworkers.org.au/). Nothing here
depends on it; these are ideas worth borrowing:

- **Its location data as a starting point.** `data/toilets.rec` (National Public Toilet Map), `data/map.rec` (worker
  reports: `rest`, `service`, `hub`, `threat` categories with Lat/Lon) and `data/facilities.rec`. The
  same open sources (e.g. the National Public Toilet Map) can be imported into this repo's own `data/`.
- **Recfiles with a schema instead of JSON.** `%mandatory`, `%allowed` and `%type ... enum` in the record
  descriptor, parsed by the ~114-line `assets/recfile.js`, which is shared by the browser and
  `tools/validate.mjs`. CI (`.github/workflows/validate-data.yml`) runs the validator on data changes.
- **Provenance fields.** `Source`, `Added`, `Confidence` (high/medium/low), `Status` (current/past) on
  every entry.
- **Suggestions without a backend.** "+ Add a spot" builds a ready-made record and opens a prefilled
  GitHub issue form (`.github/ISSUE_TEMPLATE/new-spot.yml`), or the record can be copied into WhatsApp.
- **Ground rules.** No names of workers, customers or staff; describe situations, not people; never pin
  homes.
- **A swap point for going dynamic later.** All data goes through a few `load*()` functions in
  `assets/app.js`; replacing those with API calls is the only change needed.
- **Hub-specific content** (relevant to Andrew's point): `docs/questions-for-the-hub.md` already lists the
  Hub's address (506 Elizabeth St, Multicultural Hub, from a 2024 listing — needs confirming) and what to
  ask the Hub. The landing page can lead with Hub content.

## Licence

TBD.
