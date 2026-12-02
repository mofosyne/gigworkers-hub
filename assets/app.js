// Landing page. One-way flow: URL hash -> pick view -> render from data.
// Location is used once, on the device, to sort toilets; it is never sent.

import { parseRec, flatten } from "./recfile.js";

// Simple stroke icons (24x24).
const ICON = {
  rights: "M12 21a9 9 0 1 0 0-18 9 9 0 0 0 0 18zM15 9.5c-.5-1-1.6-1.5-3-1.5-1.7 0-3 .8-3 2s1.3 1.8 3 2 3 .8 3 2-1.3 2-3 2c-1.4 0-2.5-.5-3-1.5M12 6v2M12 16v2",
  union: "M7 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM17 11a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM2 20c0-3 2-5 5-5s5 2 5 5M12 20c0-3 2-5 5-5s5 2 5 5",
  safety: "M12 3l8 3v6c0 5-3.5 8-8 9-4.5-1-8-4-8-9V6l8-3zM9 12l2 2 4-4",
  tax: "M6 3h9l3 3v15H6zM9 10h6M9 14h6M9 18h3",
  health: "M12 20s-7-4.5-7-10a4 4 0 0 1 7-2.5A4 4 0 0 1 19 10c0 5.5-7 10-7 10z",
  living: "M3 11l9-7 9 7M5 10v10h14V10M10 20v-5h4v5",
  toilets: "M12 21s-6-6.5-6-11a6 6 0 0 1 12 0c0 4.5-6 11-6 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  busy: "M4 20V10M10 20V4M16 20v-7M22 20H2",
  urgent: "M12 3l10 18H2L12 3zM12 10v4M12 17.5v.5",
  star: "M12 3l2.8 5.7 6.2.9-4.5 4.4 1 6.2L12 17.3 6.5 20.2l1-6.2L3 9.6l6.2-.9L12 3z",
  share: "M18 8a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM6 15a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM18 22a3 3 0 1 0 0-6 3 3 0 0 0 0 6zM8.6 13.5l6.8 4M15.4 6.5l-6.8 4",
  log: "M6 3h12v18H6zM9 8h6M9 12h6M9 16h3",
  pin: "M12 21s-6-6.5-6-11a6 6 0 0 1 12 0c0 4.5-6 11-6 11zM12 12a2 2 0 1 0 0-4 2 2 0 0 0 0 4z",
  send: "M22 2L11 13M22 2l-7 20-4-9-9-4 20-7z",
  sun: "M12 17a5 5 0 1 0 0-10 5 5 0 0 0 0 10zM12 1v2M12 21v2M4.2 4.2l1.4 1.4M18.4 18.4l1.4 1.4M1 12h2M21 12h2M4.2 19.8l1.4-1.4M18.4 5.6l1.4-1.4",
  moon: "M21 12.8A9 9 0 1 1 11.2 3a7 7 0 0 0 9.8 9.8z",
};

const TOPICS = [
  { id: "rights", label: "Pay & rights" },
  { id: "union", label: "Union" },
  { id: "safety", label: "Safety" },
  { id: "tax", label: "Tax & ABN" },
  { id: "health", label: "Health" },
  { id: "living", label: "Living & study" },
  { id: "toilets", label: "Toilets near me" },
  { id: "busy", label: "When's busy" },
];

const view = document.getElementById("view");

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const c of children) if (c != null) n.append(c);
  return n;
}

function icon(id) {
  const ns = "http://www.w3.org/2000/svg";
  const s = document.createElementNS(ns, "svg");
  s.setAttribute("viewBox", "0 0 24 24"); s.setAttribute("aria-hidden", "true");
  s.setAttribute("fill", "none"); s.setAttribute("stroke-width", "1.8");
  s.setAttribute("stroke-linecap", "round"); s.setAttribute("stroke-linejoin", "round");
  const p = document.createElementNS(ns, "path"); p.setAttribute("d", ICON[id]);
  s.append(p);
  return s;
}

const back = () => el("a", { href: "#/", class: "back" }, "‹ Back");
const item = (href, title, sub) =>
  el("li", {}, el("a", { href, class: "item", rel: "noopener" }, el("strong", {}, title), sub ? el("span", {}, sub) : null));

async function load(file, type, multi = []) {
  const res = await fetch(`data/${file}`);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  return (parseRec(await res.text()).types[type]?.records || []).map((r) => flatten(r, multi));
}

// ---- Saved list ("My list"): keys like "link:jobwatch-gig" or "toilet:123",
// kept on this device only. Tap star -> update storage -> redraw. ----

function getSaved() {
  try { return JSON.parse(localStorage.getItem("saved") || "[]"); } catch (e) { return []; }
}

function toggleSaved(key) {
  const list = getSaved();
  const next = list.includes(key) ? list.filter((k) => k !== key) : [...list, key];
  try { localStorage.setItem("saved", JSON.stringify(next)); } catch (e) {}
  drawSavedCount();
}

function drawSavedCount() {
  const n = getSaved().length;
  const b = document.getElementById("saved-count");
  if (b) b.textContent = n ? String(n) : "";
}

function starButton(key, title) {
  const b = el("button", { type: "button", class: "star" });
  const draw = () => {
    const on = getSaved().includes(key);
    b.setAttribute("aria-pressed", String(on));
    b.setAttribute("aria-label", `${on ? "Remove" : "Save"} ${title}`);
  };
  b.append(icon("star"));
  b.addEventListener("click", () => { toggleSaved(key); draw(); });
  draw();
  return b;
}

// A list row that can be saved: link on the left, star on the right.
const savable = (key, href, title, sub) =>
  el("li", { class: "row" },
    el("a", { href, class: "item", rel: "noopener" }, el("strong", {}, title), sub ? el("span", {}, sub) : null),
    starButton(key, title));

const toiletHref = (t) => `https://www.google.com/maps/dir/?api=1&destination=${t.Lat},${t.Lon}`;

// ---- Views: each returns the nodes to show. ----

function home(d) {
  const wa = d.channels.find((c) => c.Id === "whatsapp");
  const due = getLogs().filter((l) => !l.practice)
    .map((l) => ({ l, dl: deadlineFor(l) })).filter((x) => x.dl && x.dl.left >= 0);
  return [
    ...due.map(({ l, dl }) => el("a", { href: `#/log/${l.id}`, class: `deadline${dl.left <= 7 ? " soon" : ""}` },
      el("strong", {}, `${dl.left} day${dl.left === 1 ? "" : "s"} left`),
      el("span", {}, `${dl.rule.Title} by ${fmtDay(dl.due)}. Open your log.`))),
    el("a", { href: "#/urgent", class: "urgent" }, icon("urgent"),
      el("span", {}, "Urgent help", el("small", {}, "Hurt, crashed, deactivated or underpaid"))),
    logbookCard(),
    el("p", { class: "lead" }, "What do you need help with?"),
    el("nav", { class: "tiles", "aria-label": "Topics" },
      ...TOPICS.map((t) => el("a", { href: `#/${t.id}`, class: "tile" }, icon(t.id), t.label))),
    wa && el("a", { href: wa.Url, class: "wa", rel: "noopener" },
      el("span", {}, "Talk to other riders", el("small", {}, "Join the riders' WhatsApp group"))),
    installCard(),
    el("p", { class: "foot" }, el("a", { href: "#/send" }, "Send a message"), " · ", el("a", { href: "#/about" }, "About")),
  ];
}

function topic(d, t) {
  const links = d.links.filter((l) => l.Need.includes(t.id));
  return [back(), el("h1", {}, t.label),
    el("ul", { class: "list" }, ...links.map((l) => savable(`link:${l.Id}`, l.Url, l.Title, l.Provider))),
    el("p", { class: "foot" }, el("a", { href: `#/send/topic/${t.id}` }, "Ask the Hub or union about this"))];
}

const FLOWS = [
  { id: "hurt", label: "I'm hurt or in a crash" },
  { id: "deactivated", label: "I've been deactivated or underpaid" },
];

function urgentMenu() {
  return [back(), el("h1", {}, "Urgent help"),
    el("ul", { class: "list" }, ...FLOWS.map((f) => item(`#/urgent/${f.id}`, f.label)),
      item("#/log", "Logbook", "Notes with times, for claims and disputes")),
    el("p", { class: "note" }, "In danger right now? Call ", el("a", { href: "tel:000" }, "000"), ".")];
}

function runBar(log) {
  const n = log.entries.length;
  const open = el("a", { href: `#/log/${log.id}`, class: "act" }, "Open log");
  const end = el("button", { type: "button", class: "act" }, log.practice ? "End dry run" : "Stop");
  end.addEventListener("click", () => {
    if (log.practice) { setActive(null); deleteLog(log.id, location.hash); }
    else { setActive(null); render(data, { keepScroll: true }); toast("Log saved in your Logbook"); }
  });
  return el("div", { class: `runbar${log.practice ? " practice" : ""}`, role: "status" },
    el("span", { class: "dot", "aria-hidden": "true" }),
    el("span", { class: "runtext" }, log.practice ? `Dry run · ${n}` : `Logging · ${n}`),
    open, end);
}

// Flow screen: "what's happening?" choices. Choosing one starts the log
// (if none is running), records the choice, and opens that step's screen.
function urgentFlow(d, f) {
  const steps = d.steps.filter((s) => s.Flow === f.id).sort((a, b) => a.Order - b.Order);
  const active = getActive();
  const running = active && active.flow === f.id ? active : null;
  const chosen = new Set(running ? running.entries.map((e) => e.step).filter(Boolean) : []);

  const choose = (s) => {
    let log = getActive();
    if (!log || log.flow !== f.id) log = createLog(f.id, false);
    if (!log.entries.some((e) => e.step === s.Id)) {
      saveLogs(getLogs().map((l) => (l.id === log.id
        ? { ...l, entries: [...l.entries, { t: new Date().toISOString(), text: s.Trigger, step: s.Id }] } : l)));
    }
    location.hash = `#/urgent/${f.id}/${s.Id}`;
  };

  const practice = el("button", { type: "button", class: "linkish" }, "Not now? Do a dry run");
  practice.addEventListener("click", () => { createLog(f.id, true); render(data, { keepScroll: true }); });

  return [el("a", { href: "#/urgent", class: "back" }, "‹ Back"),
    running ? runBar(running) : null,
    el("h1", {}, f.label),
    el("p", { class: "lead-sm" }, "Tap what's happening. We'll keep a log with times as you go."),
    el("div", { class: "choices" }, ...steps.map((s) => {
      const b = el("button", { type: "button", class: `choice${chosen.has(s.Id) ? " done" : ""}` },
        el("span", {}, s.Trigger), el("span", { class: "chev", "aria-hidden": "true" }, chosen.has(s.Id) ? "✓" : "›"));
      b.addEventListener("click", () => choose(s));
      return b;
    })),
    running ? null : practice,
    el("p", { class: "note" }, "General information, not legal advice. Checked 2 Dec 2026.")];
}

// Step screen: the action for one choice, logged against the running log.
function urgentStep(d, f, s) {
  const running = getActive();
  const others = d.steps.filter((x) => x.Flow === f.id && x.Id !== s.Id).sort((a, b) => a.Order - b.Order);

  // Once a call goes ahead: tick it; in a practice run, don't dial.
  const afterCall = (ev) => {
    const log = getActive();
    if (!log || log.flow !== f.id) return;
    const check = d.checks.find((c) => c.Id === s.LogCheck);
    if (log.practice) {
      ev && ev.preventDefault();
      toast(`Dry run: this would ${(s.PhoneLabel || "call").toLowerCase()}. Ticked ✓`);
    } else {
      toast(`Logged: ${check ? check.Text : s.PhoneLabel}`);
    }
    if (check) addEntry(log.id, { t: new Date().toISOString(), text: check.Text, check: check.Id });
  };

  // Emergency numbers (Confirm: yes) ask in the page before dialling.
  const callButton = () => {
    if (s.Confirm !== "yes") {
      const a = el("a", { href: `tel:${s.Phone}`, class: "btn call-big" }, s.PhoneLabel || s.Phone);
      a.addEventListener("click", afterCall);
      return a;
    }
    const b = el("button", { type: "button", class: "btn call-big" }, s.PhoneLabel || s.Phone);
    b.addEventListener("click", () => {
      const yes = el("a", { href: `tel:${s.Phone}`, class: "btn call-yes" }, `Yes, call ${s.Phone}`);
      const no = el("button", { type: "button", class: "act" }, "Cancel");
      const sheet = el("div", { class: "sheet", role: "dialog", "aria-modal": "true", "aria-label": `Call ${s.Phone}?` },
        el("div", { class: "sheet-in" },
          el("strong", {}, `Call ${s.Phone} now?`),
          el("p", {}, "For police, ambulance or fire in an emergency."), yes, no));
      const close = () => sheet.remove();
      yes.addEventListener("click", (ev) => { afterCall(ev); close(); });
      no.addEventListener("click", close);
      sheet.addEventListener("click", (ev) => { if (ev.target === sheet) close(); });
      document.body.append(sheet);
      yes.focus();
    });
    return b;
  };

  // "Already called": for a call made outside the app.
  let called = null;
  if (s.Phone && s.LogCheck && running && running.flow === f.id) {
    const check = d.checks.find((c) => c.Id === s.LogCheck);
    const hit = check && running.entries.find((e) => e.check === check.Id);
    if (hit) called = el("p", { class: "called" }, `✓ Logged ${fmtTime(hit.t)}`);
    else if (check) {
      called = el("button", { type: "button", class: "act wide" }, "Already called");
      called.addEventListener("click", () => {
        addEntry(running.id, { t: new Date().toISOString(), text: `${check.Text} (logged after)`, check: check.Id });
        toast(`Logged: ${check.Text}`);
      });
    }
  }

  return [el("a", { href: `#/urgent/${f.id}`, class: "back" }, "‹ All steps"),
    running && running.flow === f.id ? runBar(running) : null,
    el("h1", {}, s.Title),
    s.Text ? el("p", { class: "lead-sm" }, s.Text) : null,
    s.Phone ? callButton() : null,
    called,
    s.Url ? el("a", { href: s.Url, class: "act wide", rel: "noopener" }, s.UrlLabel || "More") : null,
    el("h2", {}, "Anything else?"),
    el("div", { class: "choices" }, ...others.map((x) => {
      const done = running && running.entries.some((e) => e.step === x.Id);
      const b = el("button", { type: "button", class: `choice${done ? " done" : ""}` },
        el("span", {}, x.Trigger), el("span", { class: "chev", "aria-hidden": "true" }, done ? "✓" : "›"));
      b.addEventListener("click", () => {
        let log = getActive();
        if (!log || log.flow !== f.id) log = createLog(f.id, false);
        if (!done) saveLogs(getLogs().map((l) => (l.id === log.id
          ? { ...l, entries: [...l.entries, { t: new Date().toISOString(), text: x.Trigger, step: x.Id }] } : l)));
        location.hash = `#/urgent/${f.id}/${x.Id}`;
      });
      return b;
    })),
    el("p", { class: "note" }, "General information, not legal advice. Checked 2 Dec 2026.")];
}

function saved(d) {
  const rows = getSaved().map((key) => {
    const [kind, id] = key.split(/:(.*)/s);
    if (kind === "link") {
      const l = d.links.find((x) => x.Id === id);
      return l && { key, href: l.Url, title: l.Title, sub: l.Provider };
    }
    if (kind === "toilet") {
      const t = d.toilets.find((x) => x.Id === id);
      return t && { key, href: toiletHref(t), title: t.Name, sub: t.Hours ? `Toilet · ${t.Hours}` : "Toilet" };
    }
    return null;
  }).filter(Boolean);

  if (!rows.length) {
    return [back(), el("h1", {}, "Saved"),
      el("p", { class: "note" }, "Tap the star next to a link or toilet to keep it here. Saved on this phone only, and works offline.")];
  }

  const share = el("button", { type: "button", class: "act share" }, icon("share"), "Share list");
  share.addEventListener("click", async () => {
    const text = rows.map((r) => `${r.title}\n${r.href}`).join("\n\n");
    try {
      if (navigator.share) await navigator.share({ title: "Gig Workers Help: saved", text });
      else { await navigator.clipboard.writeText(text); share.lastChild.textContent = "Copied"; }
    } catch (e) {}
  });

  return [back(), el("h1", {}, "Saved"),
    el("ul", { class: "list" }, ...rows.map((r) => savable(r.key, r.href, r.title, r.sub))),
    el("div", { class: "acts" }, share),
    el("p", { class: "note" }, "Saved on this phone only.")];
}

function busy(d) {
  return [back(), el("h1", {}, "When's busy"),
    el("ul", { class: "list" }, ...d.times.map((t) =>
      el("li", {}, el("div", { class: "item" },
        el("strong", {}, `${t.Days} · ${t.Start === t.End ? t.Start : `${t.Start}–${t.End}`}`),
        el("span", {}, t.Where))))),
    el("p", { class: "note" }, "Approximate. From the Gig Workers' Hub.")];
}

function km(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

function toilets(d) {
  const list = el("ul", { class: "list" });
  const btn = el("button", { type: "button", class: "btn" }, "Use my location");
  btn.addEventListener("click", () => {
    if (!navigator.geolocation) { btn.textContent = "Location not available"; return; }
    btn.textContent = "Finding…";
    navigator.geolocation.getCurrentPosition((p) => {
      const { latitude: la, longitude: lo } = p.coords;
      const near = d.toilets.map((t) => ({ t, k: km(la, lo, +t.Lat, +t.Lon) }))
        .sort((a, b) => a.k - b.k).slice(0, 5);
      list.replaceChildren(...near.map(({ t, k }) => savable(`toilet:${t.Id}`,
        toiletHref(t), t.Name,
        [k < 1 ? `${Math.round(k * 1000)} m` : `${k.toFixed(1)} km`, t.Hours].filter(Boolean).join(" · "))));
      btn.remove();
    }, () => { btn.textContent = "Location blocked. Allow it, then tap again"; },
    { timeout: 15000, maximumAge: 60000 });
  });
  return [back(), el("h1", {}, "Toilets near me"), btn, list,
    el("p", { class: "note" }, "Your location stays on your phone.")];
}

function about(d) {
  const ch = (id) => d.channels.find((c) => c.Id === id);
  return [back(), el("h1", {}, "About"),
    el("ul", { class: "list" },
      ...["website", "contact-form", "whatsapp"].map(ch).filter(Boolean).map((c) => item(c.Url, c.Title))),
    el("p", { class: "note" }, "A concept page. Help links come from the Gig Workers' Hub's own list (checked 2 Dec 2026)."),
    el("p", { class: "note" }, "Toilet data: National Public Toilet Map, Australian Government, CC BY 3.0 AU. " +
      "Some coordinates © OpenStreetMap contributors, ODbL."),
    el("p", { class: "note" }, "Made on Wurundjeri and Boonwurrung Country of the Eastern Kulin Nation.")];
}

// ---- Day/night toggle: click -> save choice -> apply. ----

function isDark() {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}

function drawThemeButton() {
  const b = document.getElementById("theme");
  const dark = isDark();
  b.replaceChildren(icon(dark ? "sun" : "moon"));
  b.setAttribute("aria-label", dark ? "Switch to day mode" : "Switch to night mode");
}

function setupTheme() {
  document.getElementById("theme").addEventListener("click", () => {
    const next = isDark() ? "light" : "dark";
    document.documentElement.dataset.theme = next;
    try { localStorage.setItem("theme", next); } catch (e) {}
    drawThemeButton();
  });
  matchMedia("(prefers-color-scheme: dark)").addEventListener("change", drawThemeButton);
  drawThemeButton();
}

// ---- Logbook: timestamped notes kept on this phone only.
// Storage shape: [{ id, flow, started, entries: [{ t, text, lat?, lon? }] }].
// Action -> save to storage -> redraw the screen. ----

function getLogs() {
  try { return JSON.parse(localStorage.getItem("logs") || "[]"); } catch (e) { return []; }
}

function saveLogs(logs) {
  try { localStorage.setItem("logs", JSON.stringify(logs)); return true; } catch (e) { return false; }
}

// The log being recorded in this browser tab, if any.
function getActive() {
  let id = null;
  try { id = sessionStorage.getItem("activeLog"); } catch (e) {}
  return getLogs().find((l) => l.id === id) || null;
}
function setActive(id) {
  try { id ? sessionStorage.setItem("activeLog", id) : sessionStorage.removeItem("activeLog"); } catch (e) {}
}

// Small card that fades out after a moment.
function toast(text) {
  const t = el("div", { class: "toast", role: "status" }, text);
  document.body.append(t);
  setTimeout(() => t.remove(), 3000);
}

function startLog(flow, practice = false, open = false) {
  const log = createLog(flow, practice);
  if (open) location.hash = `#/log/${log.id}`;
  else render(data, { keepScroll: true });
}

function createLog(flow, practice = false) {
  const now = new Date().toISOString();
  const log = { id: String(Date.now()), flow, started: now, from: localDate(new Date()), practice,
    entries: [{ t: now, text: practice ? "Dry run started" : "Log started" }] };
  saveLogs([log, ...getLogs()]);
  if (!practice) keepStorage();
  setActive(log.id);
  return log;
}

function addEntry(id, entry) {
  saveLogs(getLogs().map((l) => (l.id === id ? { ...l, entries: [...l.entries, entry] } : l)));
  render(data, { keepScroll: true });
}

function setFrom(id, from) {
  saveLogs(getLogs().map((l) => (l.id === id ? { ...l, from } : l)));
  render(data, { keepScroll: true });
}

// Dates as local YYYY-MM-DD, so "days left" counts calendar days on the phone.
function localDate(dt) {
  const p = (n) => String(n).padStart(2, "0");
  return `${dt.getFullYear()}-${p(dt.getMonth() + 1)}-${p(dt.getDate())}`;
}
const dayNum = (ymd) => { const [y, m, dd] = ymd.split("-").map(Number); return Date.UTC(y, m - 1, dd) / 864e5; };
const fmtDay = (ymd) => new Date(dayNum(ymd) * 864e5).toLocaleDateString("en-AU",
  { weekday: "short", day: "numeric", month: "short", timeZone: "UTC" });

// Deadline for a log: due = from + Days. Returns null if the flow has none.
function deadlineFor(log) {
  const rule = data.deadlines.find((x) => x.Flow === log.flow);
  if (!rule || !log.from) return null;
  const due = new Date((dayNum(log.from) + Number(rule.Days)) * 864e5).toISOString().slice(0, 10);
  const left = dayNum(due) - dayNum(localDate(new Date()));
  return { rule, due, left };
}

function deadlineCard(log) {
  const dl = deadlineFor(log);
  if (!dl) return null;
  const late = dl.left < 0;
  const head = late ? "Time limit passed"
    : dl.left === 0 ? "Last day today"
    : `${dl.left} day${dl.left === 1 ? "" : "s"} left`;
  return el("div", { class: `deadline${late ? " late" : dl.left <= 7 ? " soon" : ""}` },
    el("strong", {}, head),
    el("span", {}, late ? dl.rule.Late : `${dl.rule.Title} by ${fmtDay(dl.due)}.`),
    el("a", { href: dl.rule.Url, rel: "noopener" }, "How to apply"));
}

function deleteLog(id, goTo = "#/log") {
  saveLogs(getLogs().filter((l) => l.id !== id));
  if (getActive() === null) setActive(null);
  if (location.hash === goTo) render(data, { keepScroll: true }); else location.hash = goTo;
}

const fmtTime = (iso) => new Date(iso).toLocaleString("en-AU",
  { weekday: "short", day: "numeric", month: "short", hour: "numeric", minute: "2-digit" });
const mapHref = (e) => `https://www.google.com/maps?q=${e.lat},${e.lon}`;
const flowLabel = (f) => (FLOWS.find((x) => x.id === f) || {}).label || "Log";

function logAsText(log) {
  const rule = data.deadlines.find((x) => x.Flow === log.flow);
  return [`${log.practice ? "DRY RUN ONLY, NOT A REAL RECORD. " : ""}${flowLabel(log.flow)} — log`,
    ...(rule && log.from ? [`${rule.From}: ${fmtDay(log.from)}`] : []), ...log.entries.map((e) =>
    `${fmtTime(e.t)}: ${e.text}${e.lat ? ` (location ${e.lat.toFixed(5)}, ${e.lon.toFixed(5)} ${mapHref(e)})` : ""}`),
  ].join("\n");
}

// Home card: open the latest log (or the Logbook), or start a dry run.
function logbookCard() {
  const logs = getLogs();
  const latest = logs.find((l) => !l.practice);
  const open = el("a", { href: latest ? `#/log/${latest.id}` : "#/log", class: "act" }, icon("log"),
    latest ? "Open log" : "Open logbook");
  const dry = el("button", { type: "button", class: "act" }, "Dry run");
  dry.addEventListener("click", () => { createLog("hurt", true); location.hash = "#/urgent/hurt"; });
  return el("section", { class: "logcard", "aria-label": "Logbook" },
    el("strong", {}, "Logbook"),
    el("span", {}, latest
      ? `Last log: ${flowLabel(latest.flow)}, ${fmtTime(latest.started)} · ${latest.entries.length} entries`
      : "Keep a record with times if something happens. Try a dry run first: calls won't dial."),
    el("div", { class: "acts" }, open, dry));
}

function logList() {
  const logs = getLogs();
  return [back(), el("h1", {}, "Logbook"),
    el("p", { class: "note" }, "Write down what happened, with times. Saved on this phone only."),
    el("div", { class: "acts" }, ...FLOWS.map((f) => {
      const b = el("button", { type: "button", class: "act" }, `New: ${f.label}`);
      b.addEventListener("click", () => startLog(f.id, false, true));
      return b;
    })),
    (() => { const p = el("button", { type: "button", class: "linkish" }, "Do a dry run");
      p.addEventListener("click", () => startLog("hurt", true, true)); return p; })(),
    logs.length ? el("ul", { class: "list", style: "margin-top:1rem" }, ...logs.map((l) =>
      item(`#/log/${l.id}`, `${l.practice ? "Dry run: " : ""}${flowLabel(l.flow)}`, [fmtTime(l.started), `${l.entries.length} entries`,
        (() => { const dl = deadlineFor(l); return dl ? (dl.left < 0 ? "time limit passed" : `${dl.left} days left`) : null; })()]
        .filter(Boolean).join(" · ")))) : null];
}

function logView(log) {
  if (log) setActive(log.id);
  if (!log) return [el("a", { href: "#/log", class: "back" }, "‹ Logbook"), el("p", {}, "Log not found.")];

  const box = el("textarea", { rows: "3", placeholder: "What happened? Names, numbers, what was said…", "aria-label": "New entry" });
  const add = el("button", { type: "button", class: "btn" }, "Add entry");
  add.addEventListener("click", () => {
    const text = box.value.trim();
    if (text) addEntry(log.id, { t: new Date().toISOString(), text, ...(pending ? { check: pending } : {}) });
  });

  // Checklist: an item is done once an entry carries its id.
  const checks = data.checks.filter((c) => c.Flow === log.flow).sort((a, b) => a.Order - b.Order);
  const done = new Set(log.entries.map((e) => e.check).filter(Boolean));
  let pending = null; // check id waiting for its entry to be finished in the box
  const label = (c) => c.Text.replace(/[:.]?\s*$/, "");
  const todo = checks.filter((c) => !done.has(c.Id)).map((c) => {
    const b = el("button", { type: "button", class: "chip" }, label(c));
    b.addEventListener("click", () => {
      if (c.Ask === "yes") { box.value = `${c.Text} `; pending = c.Id; box.focus(); }
      else addEntry(log.id, { t: new Date().toISOString(), text: c.Text, check: c.Id });
    });
    return b;
  });
  const ticked = checks.filter((c) => done.has(c.Id)).map((c) => el("li", {}, label(c)));
  const checklist = [
    el("h2", {}, todo.length ? `Still to do (${todo.length})` : "Checklist done"),
    todo.length ? el("div", { class: "chips" }, ...todo) : null,
    ticked.length ? el("ul", { class: "ticks", "aria-label": "Done" }, ...ticked) : null,
  ];

  const where = el("button", { type: "button", class: "act" }, icon("pin"), "Add my location");
  where.addEventListener("click", () => {
    if (!navigator.geolocation) { where.lastChild.textContent = "Location not available"; return; }
    where.lastChild.textContent = "Finding…";
    navigator.geolocation.getCurrentPosition(
      (p) => addEntry(log.id, { t: new Date().toISOString(), text: "Location",
        lat: p.coords.latitude, lon: p.coords.longitude }),
      () => { where.lastChild.textContent = "Location blocked"; },
      { enableHighAccuracy: true, timeout: 15000 });
  });

  const share = el("button", { type: "button", class: "act share" }, icon("share"), "Share log");
  share.addEventListener("click", async () => {
    const text = logAsText(log);
    try {
      if (navigator.share) await navigator.share({ title: "Incident log", text });
      else { await navigator.clipboard.writeText(text); share.lastChild.textContent = "Copied"; }
    } catch (e) {}
  });

  // Two taps to delete, no browser dialog.
  const del = el("button", { type: "button", class: "act danger" }, "Delete log");
  del.addEventListener("click", () => {
    if (del.dataset.armed) deleteLog(log.id);
    else { del.dataset.armed = "1"; del.textContent = "Tap again to delete for good"; }
  });

  const rule = data.deadlines.find((x) => x.Flow === log.flow);
  let fromField = null;
  if (rule) {
    const inp = el("input", { type: "date", value: log.from || "", max: localDate(new Date()) });
    inp.addEventListener("change", () => inp.value && setFrom(log.id, inp.value));
    fromField = el("label", { class: "from" }, rule.From, inp);
  }

  let practiceBar = null;
  if (log.practice) {
    const end = el("button", { type: "button", class: "act" }, "End dry run and delete");
    end.addEventListener("click", () => { setActive(null); deleteLog(log.id); });
    const real = el("button", { type: "button", class: "act" }, "Start a real log");
    real.addEventListener("click", () => { saveLogs(getLogs().filter((l) => l.id !== log.id)); startLog(log.flow, false, true); });
    practiceBar = el("div", { class: "practice" },
      el("strong", {}, "Dry run"),
      el("span", {}, "Try the buttons. Calls won't dial, nothing here is a real record, and it won't set reminders."),
      el("div", { class: "acts" }, end, real));
  }

  return [el("a", { href: "#/log", class: "back" }, "‹ Logbook"),
    practiceBar,
    el("h1", {}, `${log.practice ? "Dry run: " : ""}${flowLabel(log.flow)}`),
    deadlineCard(log), fromField,
    ...checklist,
    el("h2", {}, "Add a note"),
    box, add,
    el("div", { class: "acts" }, where, share,
      el("a", { href: `#/send/log/${log.id}`, class: "act" }, icon("send"), "Send to Hub or union")),
    el("h2", {}, "What you've logged"),
    el("ol", { class: "log" }, ...log.entries.map((e) => el("li", {},
      el("time", { datetime: e.t }, fmtTime(e.t)),
      el("span", {}, e.text),
      e.lat ? el("a", { href: mapHref(e), rel: "noopener" }, `${e.lat.toFixed(5)}, ${e.lon.toFixed(5)}`) : null))),
    el("p", { class: "note" }, "Tip: take photos with your camera too. This log is saved on this phone only; share it to keep a copy."),
    el("div", { class: "acts" }, del),
    installCard()];
}

// ---- Install prompt: shown on home and log screens until installed or dismissed.
// Chrome/Edge/Samsung give us an install event; Safari and Firefox need instructions. ----

let installEvent = null;
addEventListener("beforeinstallprompt", (e) => { e.preventDefault(); installEvent = e; render(data, { keepScroll: true }); });
addEventListener("appinstalled", () => { installEvent = null; render(data, { keepScroll: true }); });

const isInstalled = () => matchMedia("(display-mode: standalone)").matches || navigator.standalone === true;

function installDismissed() {
  try { return Date.now() < Number(localStorage.getItem("installHideUntil") || 0); } catch (e) { return false; }
}

function installCard() {
  if (isInstalled() || installDismissed()) return null;
  const ua = navigator.userAgent;
  const ios = /iPhone|iPad|iPod/.test(ua);
  const how = installEvent ? null
    : ios ? "In Safari, tap Share, then Add to Home Screen."
    : /Firefox/.test(ua) ? "Tap the ⋮ menu, then Install (or Add to Home screen)."
    : "Open your browser menu, then Install app or Add to Home screen.";
  const later = el("button", { type: "button", class: "act" }, "Not now");
  later.addEventListener("click", () => {
    try { localStorage.setItem("installHideUntil", String(Date.now() + 14 * 864e5)); } catch (e) {}
    render(data, { keepScroll: true });
  });
  let go = null;
  if (installEvent) {
    go = el("button", { type: "button", class: "act primary" }, "Install");
    go.addEventListener("click", async () => {
      installEvent.prompt();
      await installEvent.userChoice.catch(() => {});
      installEvent = null;
      render(data, { keepScroll: true });
    });
  }
  return el("aside", { class: "install", "aria-label": "Install this app" },
    el("strong", {}, "Install this app on your phone"),
    el("ul", {},
      el("li", {}, "Opens in one tap, even with no signal"),
      el("li", {}, "Start a log fast if something happens on a shift"),
      el("li", {}, "Your logs and saved items are less likely to be cleared by the browser")),
    how ? el("p", { class: "how" }, how) : null,
    el("div", { class: "acts" }, go, later));
}

// Ask the browser to keep this site's storage (logs) unless the user clears it.
function keepStorage() {
  if (navigator.storage && navigator.storage.persist) navigator.storage.persist().catch(() => {});
}

// ---- Send: build a structured message, then the rider copies, shares, or
// opens a contact form / email app and presses send themselves.
// Inputs -> build text -> preview -> rider's chosen action. ----

const NEEDS_FROM_ORG = ["Please call or message me back", "Help with a claim or application", "Information only"];
const PLATFORMS = ["Uber Eats", "DoorDash", "Menulog", "HungryPanda", "Fantuan", "Other / more than one"];

function getMe() {
  try { return JSON.parse(localStorage.getItem("me") || "{}"); } catch (e) { return {}; }
}
function saveMe(me) {
  try { localStorage.setItem("me", JSON.stringify(me)); } catch (e) {}
}

// Subject line from what the message is about.
function subjectFor(ctx, r) {
  const tag = r && r.Tag ? `${r.Tag}: ` : "";
  return tag + baseSubject(ctx);
}
function baseSubject(ctx) {
  if (ctx.log) {
    const dl = deadlineFor(ctx.log);
    const kind = ctx.log.flow === "hurt" ? "Urgent – hurt or crash" : "Deactivated or underpaid";
    const due = dl && dl.left >= 0 ? ` – ${dl.left} days left` : "";
    return `${ctx.log.practice ? "[DRY RUN] " : ""}[${kind}${due}] Help needed`;
  }
  if (ctx.topic) return `[Question – ${ctx.topic.label}]`;
  return "[Question] Message from a rider";
}

function buildMessage(ctx, f, r) {
  const lines = [
    ...(r ? [`To: ${r.Name}`, "", r.Greeting || "Hi,", ""] : ["Hi,", ""]),
    `About me: ${f.name || "(first name)"} · best contact: ${f.contact || "(phone or WhatsApp)"}` +
      (f.lang ? ` · language: ${f.lang}` : ""),
    `Platform: ${f.platform || "(not given)"}`,
    `What I need: ${f.need}`,
  ];
  if (ctx.log) {
    const dl = deadlineFor(ctx.log);
    if (dl) lines.push(dl.left >= 0 ? `Deadline: ${dl.rule.Title} by ${fmtDay(dl.due)} (${dl.left} days left)`
      : `Deadline: the ${dl.rule.Days}-day limit passed on ${fmtDay(dl.due)}`);
  }
  lines.push("", "What happened / my question:", f.message || "(write here)");
  if (ctx.log) lines.push("", "Log:", logAsText(ctx.log));
  lines.push("", `Thanks,`, f.name || "(first name)", "", `Sent from Gig Workers Help, ${fmtTime(new Date().toISOString())}`);
  return lines.join("\n");
}

function sendView(ctx) {
  const me = getMe();
  const field = (label, input) => el("label", { class: "field" }, el("span", {}, label), input);
  const select = (opts, value) => {
    const sel = el("select", {}, ...opts.map((o) => el("option", { value: o }, o)));
    if (value) sel.value = value;
    return sel;
  };

  const name = el("input", { type: "text", autocomplete: "given-name", value: me.name || "" });
  const contact = el("input", { type: "text", autocomplete: "tel", value: me.contact || "" });
  const lang = el("input", { type: "text", placeholder: "e.g. English, 中文", value: me.lang || "" });
  const platform = select(["", ...PLATFORMS], me.platform || "");
  const need = select(NEEDS_FROM_ORG, ctx.log ? NEEDS_FROM_ORG[1] : NEEDS_FROM_ORG[2]);
  const message = el("textarea", { rows: "4", placeholder: "In your own words…" });
  const remember = el("input", { type: "checkbox" });
  remember.checked = Boolean(me.name || me.contact);
  const preview = el("pre", { class: "preview", "aria-live": "polite" });

  // Who it's for: decides the To line, greeting, subject tag and send action.
  const whoName = `who-${Date.now()}`;
  const whoOpts = [...data.recipients.map((r) => ({ id: r.Id, label: r.Name, note: r.Note })),
    { id: "", label: "Someone else", note: "Share or copy to any app" }];
  const who = el("fieldset", { class: "who" }, el("legend", {}, "Who is this for?"),
    ...whoOpts.map((o, i) => el("label", { class: "radio" },
      el("input", { type: "radio", name: whoName, value: o.id, ...(i === 0 ? { checked: "" } : {}) }),
      el("span", {}, el("strong", {}, o.label), el("small", {}, o.note || "")))));
  const recipient = () => {
    const v = (who.querySelector("input:checked") || {}).value;
    return data.recipients.find((r) => r.Id === v) || null;
  };

  const current = () => ({ name: name.value.trim(), contact: contact.value.trim(), lang: lang.value.trim(),
    platform: platform.value, need: need.value, message: message.value.trim() });
  const draw = () => {
    const f = current();
    const r = recipient();
    preview.textContent = `Subject: ${subjectFor(ctx, r)}\n\n${buildMessage(ctx, f, r)}`;
    drawSend();
    if (remember.checked) saveMe({ name: f.name, contact: f.contact, lang: f.lang, platform: f.platform });
    else saveMe({});
  };
  who.addEventListener("change", draw);
  for (const x of [name, contact, lang, platform, need, message, remember]) {
    x.addEventListener("input", draw); x.addEventListener("change", draw);
  }

  const copyText = async () => {
    try { await navigator.clipboard.writeText(preview.textContent); return true; } catch (e) { return false; }
  };

  const sendBtn = el("button", { type: "button", class: "btn" });
  const drawSend = () => {
    const r = recipient();
    sendBtn.textContent = !r ? "Share…" : r.Kind === "email" ? `Email ${r.Name}` : `Copy and open ${r.Name} form`;
    sendBtn.hidden = false;
  };
  // Sending from a log adds an entry (and ticks any checklist items the
  // organisation covers). We can't see the other app, so it says "opened".
  const logSend = (what, r) => {
    if (!ctx.log) return;
    const log = getLogs().find((l) => l.id === ctx.log.id);
    if (!log) return;
    const now = new Date().toISOString();
    const ticks = ((r && r.Ticks) || []).filter((id) => data.checks.some((c) => c.Id === id && c.Flow === log.flow)
      && !log.entries.some((e) => e.check === id));
    const entries = [{ t: now, text: what }, ...ticks.map((id) =>
      ({ t: now, text: data.checks.find((c) => c.Id === id).Text, check: id }))];
    saveLogs(getLogs().map((l) => (l.id === log.id ? { ...l, entries: [...l.entries, ...entries] } : l)));
  };

  sendBtn.addEventListener("click", async () => {
    const r = recipient();
    const subject = subjectFor(ctx, r);
    const body = buildMessage(ctx, current(), r);
    if (r) logSend(r.Kind === "email" ? `Opened email to ${r.Name}` : `Copied and opened the ${r.Name} contact form`, r);
    else logSend("Shared the log");
    if (!r) {
      try { if (navigator.share) await navigator.share({ title: subject, text: `${subject}\n\n${body}` }); else toast((await copyText()) ? "Copied" : "Couldn't copy"); } catch (e) {}
    } else if (r.Kind === "email") {
      location.href = `mailto:${r.Email}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
    } else {
      const ok = await copyText();
      toast(ok ? "Copied. Paste it into the form." : "Select the message and copy it, then paste into the form.");
      window.open(r.Url, "_blank", "noopener");
    }
  });

  const share = el("button", { type: "button", class: "act share" }, icon("share"), "Share…");
  share.addEventListener("click", async () => {
    logSend("Shared the log");
    try {
      if (navigator.share) await navigator.share({ title: subjectFor(ctx, recipient()), text: preview.textContent });
      else toast((await copyText()) ? "Copied" : "Couldn't copy");
    } catch (e) {}
  });
  const copy = el("button", { type: "button", class: "act" }, "Copy");
  copy.addEventListener("click", async () => {
    const ok = await copyText();
    if (ok) logSend("Copied the log to send");
    toast(ok ? "Copied" : "Couldn't copy");
  });

  const title = ctx.log ? "Send this log" : ctx.topic ? `Ask about ${ctx.topic.label}` : "Send a message";
  const backTo = ctx.log ? `#/log/${ctx.log.id}` : ctx.topic ? `#/${ctx.topic.id}` : "#/";
  const nodes = [el("a", { href: backTo, class: "back" }, "‹ Back"),
    el("h1", {}, title),
    el("p", { class: "lead-sm" }, "Fill this in so staff have what they need. Nothing is sent until you press send in the next app."),
    who,
    field("First name", name), field("Best phone or WhatsApp", contact), field("Language you prefer", lang),
    field("Platform", platform), field("What you need", need), field("What happened, or your question", message),
    el("label", { class: "check" }, remember, "Remember my name and contact on this phone"),
    el("h2", {}, "Preview"), preview,
    sendBtn,
    el("div", { class: "acts" }, share, copy),
    el("p", { class: "note" }, "Share sends it to any app: email, SMS, WhatsApp to one person. Don't post logs in group chats: they include personal details.")];
  draw();
  return nodes;
}

// ---- Router ----

let data = null;

function render(d, { keepScroll = false } = {}) {
  const id = location.hash.replace(/^#\/?/, "");
  const logId = id.startsWith("log/") ? id.slice(4) : null;
  const t = TOPICS.find((x) => x.id === id);
  const flow = FLOWS.find((f) => id === `urgent/${f.id}`);
  const [, stepFlowId, stepId] = id.match(/^urgent\/([^/]+)\/(.+)$/) || [];
  const stepFlow = FLOWS.find((f) => f.id === stepFlowId);
  const step = stepFlow && d.steps.find((x) => x.Flow === stepFlow.id && x.Id === stepId);
  const nodes = id === "about" ? about(d)
    : id === "saved" ? saved(d)
    : id === "send" ? sendView({})
    : id.startsWith("send/log/") ? sendView({ log: getLogs().find((l) => l.id === id.slice(9)) })
    : id.startsWith("send/topic/") ? sendView({ topic: TOPICS.find((x) => x.id === id.slice(11)) })
    : id === "log" ? logList()
    : logId ? logView(getLogs().find((l) => l.id === logId))
    : id === "urgent" ? urgentMenu()
    : flow ? urgentFlow(d, flow)
    : step ? urgentStep(d, stepFlow, step)
    : id === "busy" ? busy(d)
    : id === "toilets" ? toilets(d)
    : t ? topic(d, t)
    : home(d);
  view.replaceChildren(...nodes.filter(Boolean));
  if (keepScroll) return;
  if (id) view.focus();
  window.scrollTo(0, 0);
}

async function main() {
  setupTheme();
  drawSavedCount();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  try {
    const [channels, times, links, toiletList, steps, deadlines, checks, recipients] = await Promise.all([
      load("hub.rec", "Channel"), load("hub.rec", "BusyTime"),
      load("links.rec", "Link", ["Need"]), load("toilets.rec", "Toilet"),
      load("urgent.rec", "Step"), load("urgent.rec", "Deadline"), load("urgent.rec", "Check"),
      load("recipients.rec", "Recipient", ["Ticks"]),
    ]);
    const d = { channels, times, links, toilets: toiletList, steps, deadlines, checks, recipients };
    data = d;
    addEventListener("hashchange", () => render(d));
    render(d);
  } catch (e) {
    view.replaceChildren(el("p", {}, "Couldn't load. Try ", el("a", { href: "https://gigworkers.org.au/" }, "gigworkers.org.au"), "."));
    console.error(e);
  }
}

main();
