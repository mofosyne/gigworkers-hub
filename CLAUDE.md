# CLAUDE.md

Read `README.md` first — it holds the concept, the Ask Izzy notes, and the project rules.

## Working rules

- Keep it a static site. No backend, no build step unless clearly justified.
- Low-complexity, unidirectional logic: answers → filter → results. Questions and services are data
  files; code just reads them.
- Services data is hand-curated JSON. Every entry needs a source URL so it can be checked.
- Don't invent services, phone numbers, or eligibility rules. If unsure, leave it out and flag it.
- The printed QR must point at a stable redirect URL, never directly at hosting. Don't hardcode the final
  domain anywhere; it isn't decided yet.
- Don't assume the physical carrier (tag, lanyard, sticker).
- Mobile first: users arrive by phone camera scan, often outdoors, possibly on a bike.
- Australian English and Australian services.
