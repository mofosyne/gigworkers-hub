# gigworkers-hub

Concept for a gig-worker-focused help landing page, inspired by [Ask Izzy](https://askizzy.org.au).

## Idea

Gig workers (delivery riders, rideshare drivers, etc.) carry a small physical item with a QR code on it — a
reflective tag on a backpack, a lanyard card, a sticker. Scanning it opens a landing page that asks a few
short questions and points the worker at relevant help: pay and conditions, safety, injury, insurance,
legal, union/advocacy, crisis lines.

Main site: [gigworkers.org.au](https://gigworkers.org.au/) (Gig Workers' Hub). Per that site (checked
2026-12-02), the physical Hub ran 2022–2025 and closed in July 2025; the riders network, research and
advocacy continue. So there is no Hub street address to send people to — contact is via the site's
contact form, its WhatsApp group for delivery workers, and its social channels.

Its [For Riders](https://gigworkers.org.au/Resources) page already curates a list worth using as the
seed for `data/`: Delivery Riders Alliance (hosted on the TWU site), JobWatch's Gig Workers Resource Hub,
Migrant Workers Centre, Young Workers Centre, Vic Gov delivery rider safety, Study Melbourne guides,
Health Translations, TFN/ABN applications, and the National Public Toilet Map. It names no insurance or
crisis services, so those are gaps to fill (with sources).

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
- Nearby-type answers: closest toilet, rest/shelter spot, bike repair or e-bike shop.
- National answers (unions, legal help, crisis lines) don't need location and should show regardless.
- The page may include its own small map for nearby results (its own implementation from `data/`, not an
  embed of another project). Keep the list as the primary view; the map is secondary on a phone.

## Data and contributions

- **Recfiles with a schema.** GNU recutils files in `data/`, with `%mandatory`, `%allowed` and
  `%type ... enum` in each record descriptor. A small parser shared by the page and a validator script;
  CI runs the validator on data changes.
- **Provenance on every entry.** `Source`, `Added`, `Confidence` (high/medium/low), `Status`
  (current/past).
- **Open data for "nearest X".** e.g. public toilets from the National Public Toilet Map (data.gov.au),
  imported into `data/` by a script.
- **Suggestions without a backend.** An "add/correct an entry" button builds a ready-made record and opens
  a prefilled GitHub issue form, or the record can be copied and sent another way (e.g. WhatsApp).
- **Ground rules.** No names of workers, customers or staff; describe situations, not people; never pin
  homes.
- **One swap point for going dynamic later.** All data goes through a few `load*()` functions; replacing
  those with API calls should be the only change needed.
- **Hub-specific content** (Andrew's point): how to reach the Hub network (WhatsApp group, contact
  form, mailing list), near the top. No physical address — the Hub space closed in July 2025.

## Docs

- [Philosophy](docs/philosophy.md): who it's for and the rules we hold to.
- [Architecture](docs/architecture.md): files, data, routes, storage, offline.
- [Roadmap](docs/roadmap.md): stages, open questions for the Hub, observations.

## Licence

TBD.
