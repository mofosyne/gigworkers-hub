# CLAUDE.md

Read `README.md` first, then `docs/philosophy.md` (the rules), `docs/architecture.md` (how it fits
together) and `docs/roadmap.md` (what's next, open questions).

## Working rules

- Keep it a static site. No backend, no build step unless clearly justified.
- Low-complexity, unidirectional logic: answers → filter → results. Questions and services are data
  files; code just reads them.
- Data is hand-curated GNU recfiles with a schema in `data/`, validated in CI. All data lives in this
  repo. Every entry needs a `Source`.
- This is a standalone concept: no links to or dependencies on other projects' repos or sites.
- Location stays on the device: geolocation is used only to sort/filter client-side, never sent.
- Don't invent services, phone numbers, or eligibility rules. If unsure, leave it out and flag it.
- The printed QR must point at a stable redirect URL, never directly at hosting. Don't hardcode the final
  domain anywhere; it isn't decided yet.
- Don't assume the physical carrier (tag, lanyard, sticker).
- Mobile first: users arrive by phone camera scan, often outdoors, possibly on a bike.
- Australian English and Australian services.
- Bump `VERSION` in `sw.js` whenever files change; add new files to its list.
- New urgent steps: run `node tools/check-flows.mjs`; every action/item needs `Source:` and `Checked:`.
- Run `python3 tests/e2e.py` before pushing (phone size; fails on any console or page error). Add a
  scenario for every new flow or bug fix. CI runs it on every push.
- Always push straight to `main` (no branches or PRs), and only after the full e2e run passes.
