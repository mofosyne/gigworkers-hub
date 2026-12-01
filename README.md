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
3. Services as a hand-curated JSON file.
4. Answers narrow a filter over that file — one-directional: answers → filter → results.

## Licence

TBD.
