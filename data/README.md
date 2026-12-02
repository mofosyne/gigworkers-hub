# data/

GNU recutils files. Check edits with `node tools/validate.mjs` (CI runs it, plus `recfix --check`).

| File | What | Upstream source | Licence | Edit |
|---|---|---|---|---|
| `map.rec` | Worker reports: hangouts, threats, rest spots, services, tips, Hub locations | Paper map marked up by workers at the Gig Workers' Hub, Nov 2023 (names removed, `Confidence: low` where handwriting was unclear); public listings | — | By hand |
| `facilities.rec` | Universities, TAFEs, study spaces | Hand-curated; coordinates from OpenStreetMap Nominatim | Coordinates: ODbL (© OpenStreetMap contributors) | By hand |
| `hub.rec` | Hub contact channels (no street address: Hub space closed July 2025); typical busy times | gigworkers.org.au, checked 2026-12-02 | — | By hand |
| `links.rec` | Help links by need: rights, union, safety, tax, health, living | Hub's For Riders page, checked 2026-12-02; `Note` text is our own summary | — | By hand |
| `urgent.rec` | Urgent-help steps: hurt or in a crash; deactivated or underpaid | Official pages (TAC, Fair Work Commission, Fair Work Ombudsman, Uber, DoorDash, Triple Zero), checked 2026-12-02 | — | By hand |
| `recipients.rec` | Organisations the Send screen can address (Hub, TWU Vic/Tas, TAC, Fair Work Commission, Fair Work Ombudsman), with which items suggest them | Each org's own contact page, checked 2026-12-02 | — | By hand |
| `bike.rec` | "My bike" tips (record details, serial, marking, locks, insurance) | Victoria Police: bike theft, checked 2026-12-02 | — | By hand |
| `cases.rec` | Published cases per flow, summarised without names (FWC decisions, news, law-firm write-ups) | Each case's own source and date, checked 2026-12-02 | — | By hand |
| `toilets.rec` | Public toilets, inner Melbourne | National Public Toilet Map, Australian Government (data.gov.au), imported 2026-10-29 | CC BY 3.0 AU | Generated: `python3 tools/import_toilets.py <CSV>` |

Ground rules for hand-edited entries: no names of workers, customers or staff; describe situations, not
people; rough locations are fine; never pin homes.

Both Hub entries in `map.rec` are `Status: past`: gigworkers.org.au (checked 2026-12-02) says the
physical Hub closed in July 2025.
