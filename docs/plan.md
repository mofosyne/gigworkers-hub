# Plan

## Done

- Ask Izzy-style home: Urgent help banner, eight topic tiles, riders' WhatsApp banner; one topic per
  screen (hash routes). Styled to match gigworkers.org.au, with the Hub's logo. Day/night toggle.
- **Urgent help** (`data/urgent.rec`): "I'm hurt or in a crash" (000, TAC, Uber and DoorDash accident
  claims, legal help) and "I've been deactivated or underpaid" (Fair Work Commission unfair deactivation,
  21-day limit; minimum pay since 17 Aug 2026; TWU; JobWatch). Every step has an official source.
- **Offline and installable**: web app manifest, home-screen icons, service worker that pre-caches the
  whole site (about 100 KB plus toilets) and refreshes in the background.
- **Saved list** (like Ask Izzy's "My list"): star links and toilets; Saved screen from the header
  star with a count; share or copy the list. Stored on the phone only, works offline.
- **Logbook**: "Start a log" at the top of each urgent flow. Timestamped entries, one-tap prompts
  (called 000, driver rego, witness, photos, reported in app…), optional location, share as text,
  two-tap delete. Stored on the phone only.
- **Checklist in each log** (`Check` records in `data/urgent.rec`): "Still to do (n)" at the top,
  ticked items below; ticked by the entry the item adds.
- **Dry run** (was "practice run"): try a log without it counting; labelled "Dry run", no home reminders,
  one-tap "End practice and delete" or "Start a real log".
- **Choice-driven urgent flows**: each flow is a list of "what's happening?" choices (`Trigger` on
  steps). Choosing one starts the log if none is running, records the choice, and opens a dedicated
  step screen (call, links, "Already called", "Anything else?"). Logging can't be forgotten.
- **Send screen** (`data/recipients.rec`): pick who it's for first; message opens with "To:" and that
  org's greeting, subject starts with its tag, ends "Thanks, <name>". Sending from a log is logged ("Opened email to TWU…", "Copied and opened the
  Hub contact form", "Shared the log") and ticks items the org covers (`Ticks`, e.g. TWU → "Contacted the union"). Structured for staff (subject with type and days
  left, name, best contact, language, platform, what I need, deadline, message, full log). Send to the
  Hub (copies, opens its contact form), TWU Vic/Tas (opens email app), or Share/Copy to any app. The
  app never sends by itself. From a log, a topic screen, or "Send a message" on home. Name/contact
  can be remembered on the phone.
- **Logbook card on home**: "Open log" (latest real log, or the Logbook) and "Dry run" (starts a
  dry run of the hurt/crash flow).
- **Running log bar**: once a log starts you stay on the steps, with a sticky "● Logging · n" bar
  (Open log / Stop). Call buttons dial and also tick their checklist item (`LogCheck` on steps).
  In a dry run they don't dial; a card says "Dry run: this would call 000. Ticked ✓".
  Emergency numbers (`Confirm: yes`, currently 000) open an in-page "Call 000 now?" sheet first
  (Yes / Cancel / tap outside), so a stray tap can't start a call; TAC dials directly.
  "Already called" logs a call made outside the app (marked "logged after"); then shows "✓ Logged <time>".
- **Install prompt** at the bottom of home and log screens: why install (one tap, works offline,
  start a log fast, storage less likely to be cleared). One-tap Install where the browser supports it
  (Chrome, Edge, Samsung); short instructions for Safari and Firefox. "Not now" hides it for 14 days;
  hidden once installed. Starting a real log asks the browser to keep the site's storage.
- **Deadline countdown**: a deactivation log records the deactivation date (editable) and counts down
  the Fair Work Commission's 21-day limit (`Deadline` records in `data/urgent.rec`, sourced). Open
  deadlines show as a reminder card at the top of home.
- Data from gigworkers.org.au (`hub.rec`, `links.rec`), toilets, worker reports, facilities; CI validation.

## To do

Ordered by value to a rider standing next to their bike.

- [ ] **Chinese (Simplified, then Traditional).** Evidence so far: the Hub's media page features
      HungryPanda riders; Gig Insider (a friend of the Hub) offers Simplified and Traditional Chinese;
      HungryPanda and Fantuan mainly serve Chinese-speaking customers. Start with tile labels and the two
      urgent flows. `data/strings.rec` with per-language fields and English fallback. A native speaker
      reviews before it goes live; no unreviewed machine translation. Confirm languages with the Hub poll.
- [ ] **Your platform screen.** Per app (Uber Eats, DoorDash, Menulog, HungryPanda, Fantuan): support,
      safety reporting and insurance contacts, from each platform's own pages. Note: insurance differs by
      platform and DoorDash changed insurer on 1 Oct 2026, so recheck these regularly.
- [ ] **More "near me".** Drinking fountains (City of Melbourne open data); safe rest spots from
      `map.rec` worker reports, showing only `Confidence: high`.
- [ ] **"Did this help?"** link on each screen, opening a prefilled GitHub issue for dead links and gaps.
- [ ] **Small map** for nearby results (own implementation from `data/`; the list stays primary).
- [ ] **Recheck dates.** Urgent steps and links carry `Checked:`; recheck anything older than 3 months.
      Watch for: Fair Work Commission fee (changes 1 July), minimum pay rate (reviewed with the Annual
      Wage Review), further minimum standards orders for "last mile" delivery.
- [ ] **Logbook photos.** Attach photos to entries (IndexedDB, on-device), and export a log as a PDF or
      text file. Currently photos are left to the phone's camera roll.
- [ ] **More deadlines**, only where an official source states one (e.g. TAC claim time limits; the TAC
      page we checked didn't state one).
- [ ] **Short-URL redirect**, then test-print QR tags (day, night, through the clear label).

## Observations

- **Name clash.** The TWU's sign-up page (fooddelivery.twu.com.au) is headed "Join the Gig Workers' Hub".
  It is not connected to gigworkers.org.au. The page labels it "TWU, separate from gigworkers.org.au".
- **Gig Insider** (giginsider.com.au) is a friend of the Hub. Its About page says it is a publishing
  framework with demonstration articles, so it is listed but not used as a source of facts.
- **Ask Izzy** is losing about $2m a year of federal funding (per the Help Ask Izzy campaign), so a small
  self-maintained page has value.
- **The physical Hub closed in July 2025**; the riders network continues online. No street address.
- gigworkers.org.au disables pinch-zoom (`user-scalable=no`); this page deliberately doesn't.

## Questions for Andrew (copy-paste)

1. **Languages.** Which 2–3 languages besides English would riders most use? Could we run a quick poll in
   the WhatsApp group? (Signs point to Chinese first.)
2. **Short URL for the tags.** Would the Hub host a redirect on gigworkers.org.au (e.g. a short path) that
   points to this page? Printed QR tags can't be changed, but a redirect can.
3. **Top of the page.** Is "Urgent help, then topics, then WhatsApp" the right order, or is there
   something more Hub-specific you'd put first?
4. **Urgent help.** Could someone at the Hub check the "hurt" and "deactivated" steps? Are there crisis,
   legal or insurance contacts the Hub already trusts?
5. **An intake address.** Is there an email (or a form endpoint you're happy for us to post to) where
   riders' messages and logs should go? Right now the app copies the message and opens your contact
   form; with an address it could open the rider's email app with everything filled in.
6. **Menulog and HungryPanda.** Do riders know what injury cover those apps have now? We couldn't find an
   official page yet.
