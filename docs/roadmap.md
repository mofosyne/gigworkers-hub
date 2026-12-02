# Roadmap

Open work is tracked as GitHub issues (labels: `stage-2`, `stage-3`, `later`, `needs-hub`).

Stages rather than dates: each stage ends when its checklist is done. Ordered within a stage by value
to a rider standing next to their bike.

## Stage 1: Concept (done, Dec 2026)

- [x] Home in the Ask Izzy style, matched to gigworkers.org.au, with the Hub's logo; day/night toggle.
- [x] Topic screens from the Hub's own For Riders list; toilets near me; busy times.
- [x] **Urgent** (at the scene): one question per screen; 000 behind an in-page confirmation; swap
      details with quick-capture; report to police (Assistance Line, station finder, TIS interpreter).
- [x] **After**: tick list in a tree (claims, insurance, help; deactivation, pay), progress count.
- [x] **Logbook**: starts automatically, timestamps, checklist, location, share; carries from urgent
      into after; resume banner; close/reopen; Fair Work Commission 21-day countdown.
- [x] **Dry run**: practise everything; calls never dial.
- [x] **Send**: structured message to the Hub (contact form) or TWU Vic/Tas (email), or any app; sends
      are logged.
- [x] **Saved list**, offline, installable with an install prompt.
- [x] **My bike** (now part of My details): details saved on the phone (make, model, colour, serial, own code) with Victoria
      Police tips; **"My bike was stolen"** flow: force or danger? → 000, else report (details ready to
      read out or copy, Police Assistance Line, online report, TIS); after: insurer, Hub or union.
- [x] **"An order or item was stolen"**: danger? → don't chase, get safe, 000; tell the platform in
      writing (order number, screenshots); report to police; after: dispute withheld pay within 14 days
      (countdown starts when the rider enters the date), union, JobWatch.
- [x] **"Not sure where to start?"** guide on every after list: yes / no / not sure questions that end
      at the one item to do next. Reading or answering doesn't create a log; doing something does.
- [x] **Guide → request**: "Ask the Hub or union for help with this" on each item writes a ready-made
      request from the guide answers ("My situation: …"), no log needed.
- [x] **More recipients**: TAC (email), Fair Work Commission (email), Fair Work Ombudsman (online enquiry),
      each suggested first on the matching item, with "Or call".
- [x] **Log model**: urgent always logs. Non-urgent logs only when the rider acts: a message is logged as
      "Prepared" when generated and "Sent" when the rider confirms (prompt on Send, or "I've sent this" in
      the log); sent ticks e.g. "Contacted the union".
- [x] **My details** on home: Me (name, contact, language, platform) and My bike; fills Send and theft reports.
- [x] **Urgent help is a triage:** red "Danger now" (Call 000, hurt or crash), yellow "Act soon" (time
      limits or evidence that can go: account deactivated, bike stolen, order stolen), green "Not urgent"
      (after an incident). Colour always comes with words. Deactivation gets two right-now steps (save
      evidence; the 21 days have started) before its after list.
- [x] **Review tools:** the review page is now story maps: each flow's scene questions, after guide and tick
      list, plus the home "Not sure?" guide (boxes and arrows, tap for details, dry run from any node);
      download each data file or all as a zip; import edited files (or a zip) to preview them across the
      app in that tab, with the CI checks shown as warnings.
- [x] (#15) Story map editor (#/edit, from the review page): drag boxes, drag Y/N/?/→ handles onto a box to
      link, edit any field, rename Ids (links follow), add/delete boxes, undo; warns, never blocks; edits
      preview across the app; Download all (.zip) to send to the maintainer. Happy path along the top, named
      jump points, streams (framed runs of steps: drag to reorder, insert after, delete and join up).
- [x] **UX review fixes (2 Dec):** no Start screen (picking an urgent flow opens the first question and
      starts the log; False alarm deletes it); big gated "Call 000" at the top of Urgent help; every tap
      target at least 44px (tested); darker grey text and small text at least ~15px for outdoors.
- [x] UX review, round 2: My details below the tiles (stays near the top while the bike is only on this
      phone); Night/Day mode in ⋯; one-line install card with "Why?"; Send shows the suggested recipient
      with "Send to someone else" for the rest; Platform says "(choose)"; Logbook lists logs only, with an
      empty state; links that leave the app marked ↗.
- [x] **Home tidy:** Logbook and Dry run moved to the ⋯ menu. "After an incident" sits under "What do you
      need help with?" and is highlighted for 30 days after a real incident log starts (or while its time
      limit runs), linking straight to that flow's next steps.
- [x] **Common questions:** short sourced answers (ATO, Fair Work) on topic pages and in the ⋯ menu: ABN,
      GST, tax return, tax not withheld, minimum pay, deactivation. More to add with the Hub.
- [x] **"Not sure?" on home:** yes/no/not sure questions (data/triage.rec) that point to Urgent help, After
      an incident, a topic, or Ask the Hub. Danger or "not sure" about danger goes to Urgent help.
- [x] **Keep a copy off your phone:** print card or save as PDF, send to myself, Victoria Police's paper
      record form. The rider ticks "Got a copy?" and it's logged in a "Getting ready" log; home nudges until then.
- [x] **Have ready** lists on items (TAC claim, Uber insurance, FWC F89, minimum pay, withheld pay, insurer
      after theft), each from the official page; **TAC one-year countdown** (shown on home only in the last 60 days).
- [x] **Review page** (`#/review`, in the ⋯ menu): every flow as a tree with node Ids, `urgent.rec` line
      numbers linking to GitHub, sources, checklist items, deadlines and cases. Header ⋯ menu for Logbook,
      My details, Saved, Send, About, Review.
- [x] **False alarm** on urgent screens: two taps deletes the log and returns home.
- [x] **Fresh code when online**: the service worker is network-first, cached copy only offline.
- [x] **Dry run from home**: the real Urgent help button glows with "Press me".
- [x] **Real cases** under each after list (`data/cases.rec`): FWC deactivation decisions (won, won
      despite reactivation, dismissed on the 6-month test), a TAC car-dooring case, the ABC's HungryPanda
      deductions report. No names; source and date on each.
- [x] Data in recfiles with sources; CI validation; GitHub Pages deploy.

## Stage 2: Pilot with the Hub

Needs answers from the Hub (questions below).

- [ ] Hub reviews the urgent and after steps; add any contacts they trust. (#3)
- [ ] (#4) **Chinese** (Simplified, then Traditional) for tiles and both flows: `data/strings.rec` with
      English fallback, reviewed by a native speaker. Confirm languages with a WhatsApp poll.
- [ ] Hub intake address, if they have one, so the Hub option opens the email app like TWU's does. (#5)
- [ ] (#6) **Short-URL redirect** under the Hub's control; test-print QR tags (day, night, through the clear
      label).
- [x] Commit the end-to-end tests (`tests/e2e.py`, Playwright, phone size) and run them in CI.
- [ ] A handful of riders try it, including a dry run; fix what confuses them. (#7)

## Stage 3: Launch

- [ ] (#8) **Your platform** screen: support, safety reporting and insurance per app (Uber Eats, DoorDash,
      Menulog, HungryPanda, Fantuan), from each platform's own pages.
- [ ] (#9) **Recheck routine**: anything with `Checked:` older than 3 months. Watch the Fair Work Commission
      fee (changes 1 July), minimum pay (Annual Wage Review), further minimum standards orders.
- [ ] "Did this help?" link on each screen, opening a prefilled GitHub issue. (#10)
- [ ] Choose a licence. (#11)

## Later

- [ ] (#14) A real case for bike theft (none found yet that's published and suitable).
- [ ] (#12) More "near me": drinking fountains (City of Melbourne open data); rest spots from worker reports
      (`map.rec`, `Confidence: high` only); a small map view (list stays primary).
- [ ] (#13) Logbook photos (on the phone, IndexedDB) and export as PDF.
- [ ] More deadlines, only where an official source states one.
- [ ] More languages, per the Hub's poll.

## Questions for Andrew (copy-paste; tracked in #2)

1. **Languages.** Which 2–3 languages besides English would riders most use? Could we run a quick poll in
   the WhatsApp group? (Signs point to Chinese first.)
2. **Short URL for the tags.** Would the Hub host a redirect on gigworkers.org.au (e.g. a short path) that
   points to this page? Printed QR tags can't be changed, but a redirect can.
3. **Top of the page.** Is "Urgent help, Logbook, After an incident, then topics" the right order, or is
   there something more Hub-specific you'd put first?
4. **Check the steps.** Could someone at the Hub check the urgent and after steps? Are there crisis,
   legal or insurance contacts the Hub already trusts?
5. **An intake address.** Is there an email (or a form endpoint you're happy for us to post to) where
   riders' messages and logs should go?
6. **Menulog and HungryPanda.** Do riders know what injury cover those apps have now? We couldn't find an
   official page yet.
7. **Stolen orders.** We've built a flow (don't chase; tell the platform in writing; report to police;
   dispute withheld pay within 14 days). Does it match what the Hub tells riders? Anything to add?

## Observations

- **Name clash.** The TWU's sign-up page (fooddelivery.twu.com.au) is headed "Join the Gig Workers' Hub".
  It is not connected to gigworkers.org.au; the page labels it "TWU, separate from gigworkers.org.au".
- **Gig Insider** (giginsider.com.au) is a friend of the Hub. Its About page says it carries
  demonstration articles, so it's listed but not used as a source of facts.
- **Ask Izzy** is losing about $2m a year of federal funding (per the Help Ask Izzy campaign).
- **The physical Hub closed in July 2025**; the riders network continues online. No street address, no
  published email or phone.
- **Police Assistance Line** isn't for emergencies or crashes where someone was injured (per Victoria
  Police); injury crashes without police attending must be reported at a police station.
- **Hub space**: an ABC article (Nov 2026) mentions a rest space on Elizabeth St, but that's likely out
  of date; gigworkers.org.au (closed July 2025) is treated as current. The app uses the ABC article only
  for the riders' accounts of deductions, not for the Hub's details.
- **Withheld pay**: under the delivery minimum standards, platforms may withhold pay only for
  fraudulent conduct and must state the amount; workers have 14 days to dispute (Fair Work Ombudsman).
  The page doesn't directly address charging riders for stolen orders, so the app doesn't claim either way.
- gigworkers.org.au disables pinch-zoom (`user-scalable=no`); this page deliberately doesn't.
