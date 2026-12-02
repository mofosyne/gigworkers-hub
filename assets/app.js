// Landing page. One-way flow: URL hash -> pick view -> render from data.
// Location is used once, on the device, to sort toilets; it is never sent.

import { parseRec, flatten, validate } from "./recfile.js";
import { makeZip, readZip } from "./zip.js";
import { editorView } from "./editor.js";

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
const isOut = (href) => /^https?:/.test(href);
const item = (href, title, sub) =>
  el("li", {}, el("a", { href, class: `item${isOut(href) ? " out" : ""}`, rel: "noopener" }, el("strong", {}, title), sub ? el("span", {}, sub) : null));

// Data file text. An imported copy (review page, this tab only) wins over
// the published file, so reviewers can preview their edits.
const imported = (file) => { try { return sessionStorage.getItem(`import:${file}`); } catch (e) { return null; } };
const importedFiles = () => { try { return Object.keys(sessionStorage).filter((k) => k.startsWith("import:")).map((k) => k.slice(7)); } catch (e) { return []; } };
const textCache = {};
function dataText(file) {
  const own = imported(file);
  if (own !== null) return Promise.resolve(own);
  return (textCache[file] ||= fetch(`data/${file}`).then((res) => {
    if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
    return res.text();
  }));
}

async function load(file, type, multi = []) {
  return (parseRec(await dataText(file)).types[type]?.records || []).map((r) => flatten(r, multi));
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
    el("a", { href, class: `item${isOut(href) ? " out" : ""}`, rel: "noopener" }, el("strong", {}, title), sub ? el("span", {}, sub) : null),
    starButton(key, title));

const toiletHref = (t) => `https://www.google.com/maps/dir/?api=1&destination=${t.Lat},${t.Lon}`;

// "My details" card on home. Sits below the topics, except while the bike
// details are only on this phone (no copy confirmed yet).
const detailsNudge = () => BIKE_FIELDS.some(([k]) => getBike()[k]) && !getBike().copiedAt;
function detailsCard() {
      const meOk = Boolean(getMe().name || getMe().contact);
      const bikeOk = BIKE_FIELDS.some(([k]) => getBike()[k]);
      const copied = Boolean(getBike().copiedAt);
      const status = bikeOk && !copied ? "Bike saved on this phone only. Print or send yourself a copy."
        : meOk && bikeOk ? "Your details and bike are saved, with a copy off your phone."
        : meOk ? "Saved: you. Add your bike, in case it's stolen."
        : bikeOk ? "Saved: your bike. Add your name and contact."
        : "Your contact and bike details, for messages and theft reports";
      return el("a", { href: "#/details", class: "aftercard" },
        el("span", {}, el("strong", {}, "My details"), el("small", {}, status)),
        el("span", { class: "chev", "aria-hidden": "true" }, "›"));
    }

// "After an incident" card on home: highlighted for AFTER_HOT_DAYS after a
// real incident log starts, or while one of its time limits is still running.
const AFTER_HOT_DAYS = 30;
function recentIncident() {
  const today = dayNum(localDate(new Date()));
  return getLogs().filter((l) => !l.practice && !isNoteLog(l.flow))
    .map((l) => ({ l, day: today - dayNum(localDate(new Date(l.started))) + 1, dl: deadlineFor(l) }))
    .find((x) => x.day <= AFTER_HOT_DAYS || (x.dl && x.dl.left >= 0)) || null;
}
function afterCard() {
  const hot = recentIncident();
  const f = hot && flowById(hot.l.flow);
  const sub = hot ? `${f ? f.after : "Your incident"}: day ${hot.day}. See what to do next.`
    : "Claims, insurance, deactivation, pay";
  return el("a", { href: hot && f ? `#/after/${f.id}` : "#/after", class: `aftercard${hot ? " hot" : ""}` },
    el("span", {}, el("strong", {}, "After an incident"), el("small", {}, sub)),
    el("span", { class: "chev", "aria-hidden": "true" }, "›"));
}

// ---- Views: each returns the nodes to show. ----

function home(d) {
  const wa = d.channels.find((c) => c.Id === "whatsapp");
  return [
    deadlineReminders(),
    dryPending() ? dryNote("Press the orange button, just like you would for real. Calls won't dial.") : null,
    el("a", { href: "#/urgent", class: `urgent${dryPending() ? " glow" : ""}` }, icon("urgent"),
      el("span", {}, "Urgent help", el("small", {}, "Hurt, crash, theft, deactivated: right now")),
      dryPending() ? el("span", { class: "pressme" }, "Press me") : null),
    detailsNudge() ? detailsCard() : null,
    el("p", { class: "lead" }, "What do you need help with?"),
    afterCard(),
    el("a", { href: "#/unsure", class: "aftercard guide unsure" },
      el("span", {}, el("strong", {}, "Not sure?"), el("small", {}, "Answer a few yes/no questions and we'll show you where to go.")),
      el("span", { class: "chev", "aria-hidden": "true" }, "›")),
    el("nav", { class: "tiles", "aria-label": "Topics" },
      ...TOPICS.map((t) => el("a", { href: `#/${t.id}`, class: "tile" }, icon(t.id), t.label))),
    detailsNudge() ? null : detailsCard(),
    wa && el("a", { href: wa.Url, class: "wa", rel: "noopener" },
      el("span", {}, "Talk to other riders", el("small", {}, "Join the riders' WhatsApp group"))),
    installCard(),
    el("p", { class: "foot" }, el("a", { href: "#/send" }, "Send a message"), " · ", el("a", { href: "#/about" }, "About")),
  ];
}

// Home "Not sure?" guide (data/triage.rec): yes/no/not sure questions that
// end at a screen in this app. Routing only, so nothing is logged.
function unsureView(d, id) {
  const n = d.triage.find((x) => x.Id === (id || "start"));
  if (!n) return [back(), el("p", {}, "Not found. ", el("a", { href: "#/unsure" }, "Start again"), ".")];
  const restart = el("p", { class: "foot" }, el("a", { href: "#/unsure" }, "Start again"), " · ", el("a", { href: "#/" }, "Home"));
  if (n.Kind === "end") {
    return [back(), el("p", { class: "note" }, "Not sure?"), el("h1", {}, "Try this"),
      el("a", { href: n.Go, class: "btn big" }, n.Title),
      n.Text ? el("p", { class: "lead-sm" }, n.Text) : null,
      n.Go !== "#/send" ? el("p", {}, "Not what you need? ", el("a", { href: "#/send" }, "Ask the Hub"), ".") : null,
      restart];
  }
  const ans = (label, target, cls) => el("a", { href: `#/unsure/${target}`, class: `${cls} answer` }, label);
  return [back(), el("p", { class: "note" }, "Not sure?"),
    el("h1", { class: "q" }, n.Title),
    n.Text ? el("p", { class: "lead-sm" }, n.Text) : null,
    el("div", { class: "answers" }, ans("Yes", n.Yes, "btn"), ans("No", n.No, "act"), ans("Not sure", n.Unsure || n.No, "act")),
    n.Id !== "start" ? restart : null];
}

// Common questions (data/faq.rec): tap a question to see the short answer
// and where it comes from.
const SOURCE_NAMES = { "community.ato.gov.au": "ATO Community", "ato.gov.au": "ATO", "business.gov.au": "business.gov.au", "fairwork.gov.au": "Fair Work Ombudsman", "fwc.gov.au": "Fair Work Commission" };
function sourceName(url) {
  const host = new URL(url).hostname.replace(/^www\./, "");
  const key = Object.keys(SOURCE_NAMES).find((k) => host === k || host.endsWith(`.${k}`));
  return key ? SOURCE_NAMES[key] : host;
}
function faqList(faqs) {
  if (!faqs.length) return null;
  return el("div", { class: "faq" }, ...faqs.sort((a, b) => a.Order - b.Order).map((f) => el("details", { id: `faq-${f.Id}` },
    el("summary", {}, f.Question),
    el("p", {}, f.Answer),
    el("p", { class: "small" }, "Source: ", ...f.Source.flatMap((u, i) => [i ? ", " : "", el("a", { href: u, rel: "noopener" }, sourceName(u))]),
      `. Checked ${new Date(dayNum(f.Checked) * 864e5).toLocaleDateString("en-AU", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })}.`))));
}
function faqView(d) {
  return [back(), el("h1", {}, "Common questions"),
    ...TOPICS.filter((t) => d.faqs.some((f) => f.Topic === t.id)).flatMap((t) => [
      el("h2", {}, el("a", { href: `#/${t.id}` }, t.label)), faqList(d.faqs.filter((f) => f.Topic === t.id))]),
    el("p", { class: "note" }, "General information, not legal or tax advice."),
    el("p", { class: "foot" }, "Question not here? ", el("a", { href: "#/send" }, "Ask the Hub"), ".")];
}

function topic(d, t) {
  const links = d.links.filter((l) => l.Need.includes(t.id));
  const faqs = d.faqs.filter((f) => f.Topic === t.id);
  return [back(), el("h1", {}, t.label),
    faqs.length ? el("h2", {}, "Common questions") : null,
    faqList(faqs),
    faqs.length ? el("h2", {}, "Where to get help") : null,
    el("ul", { class: "list" }, ...links.map((l) => savable(`link:${l.Id}`, l.Url, l.Title, l.Provider))),
    el("p", { class: "foot" }, el("a", { href: `#/send/topic/${t.id}` }, "Ask the Hub or union about this"))];
}

// level: the Urgent help triage (red / yellow / green). red = danger now; yellow = act soon (time
// limits, evidence that can disappear). urgent: label on that screen.
const FLOWS = [
  { id: "hurt", label: "I'm hurt or in a crash", after: "After a crash or injury", level: "red" },
  { id: "deactivated", label: "I've been deactivated or underpaid", urgent: "My account was deactivated", after: "I've been deactivated or underpaid", level: "yellow" },
  { id: "theft", label: "My bike was stolen", after: "After a bike theft", level: "yellow" },
  { id: "order", label: "An order or item was stolen", after: "After a stolen order", level: "yellow" },
];
const flowById = (id) => FLOWS.find((f) => f.id === id);
const nodeById = (id) => data.steps.find((s) => s.Id === id);
const hasNow = (flowId) => data.steps.some((s) => s.Flow === flowId && s.Phase === "now");

function urgentMenu() {
  return [back(), el("h1", {}, "Urgent help"),
    dryPending() ? dryNote("Pick what you'd tap for real.") : null,
    el("p", { class: "lead-sm" }, "Pick what happened. We keep a log with times as you go."),
    triageBand("red", "Danger now", null, [call000(),
      el("p", { class: "note" }, "Police, ambulance or fire. You'll be asked to confirm."),
      ...urgentItems("red")]),
    triageBand("yellow", "Act soon", "Time limits, or evidence that can disappear", urgentItems("yellow")),
    triageBand("green", "Not urgent", null, [el("ul", { class: "list" },
      item("#/after", "After an incident", "Claims, insurance, deactivation, pay"))])];
}

// One band of the Urgent help triage: colour plus words, never colour alone.
function triageBand(level, title, sub, children) {
  return el("section", { class: `triage t-${level}`, "aria-label": title },
    el("h2", {}, el("span", { class: "tdot", "aria-hidden": "true" }), title, sub ? el("small", {}, sub) : null),
    ...children);
}
function urgentItems(level) {
  const fs = FLOWS.filter((f) => f.level === level && hasNow(f.id));
  return fs.length ? [el("ul", { class: "list" }, ...fs.map((f) => item(`#/urgent/${f.id}`, f.urgent || f.label)))] : [];
}

function afterMenu() {
  return [back(), el("h1", {}, "After an incident"),
    el("p", { class: "lead-sm" }, "Work through these at your own pace. Tick things off as you go; it's all kept in your log."),
    el("ul", { class: "list" }, ...FLOWS.map((f) => item(`#/after/${f.id}`, f.after))),
    deadlineReminders()];
}

// ---- Which log a flow writes to ----
// The tab's active log if it matches the flow; otherwise carry on the most
// recent open real log for that flow from the last 30 days; otherwise start one.
function openLogFor(flowId) {
  const a = getActive();
  if (a && a.flow === flowId) return a;
  const recent = getLogs().find((l) => !l.practice && !l.closed && l.flow === flowId
    && Date.now() - Date.parse(l.started) < 30 * 864e5);
  if (recent) { setActive(recent.id); return recent; }
  return createLog(flowId, false);
}

// Confirm a prepared message was sent: adds "Sent …" and ticks any
// checklist items the organisation covers (e.g. TWU -> "Contacted the union").
function markSent(logId, preparedId, to, ticks = []) {
  const log = getLogs().find((l) => l.id === logId);
  if (!log || log.entries.some((e) => e.sent === preparedId)) return;
  const t = now();
  const extra = ticks.filter((id) => data.checks.some((c) => c.Id === id && c.Flow === log.flow)
    && !log.entries.some((e) => e.check === id)).map((id) => ({ t, text: data.checks.find((c) => c.Id === id).Text, check: id }));
  appendEntries(logId, [{ t, text: `Sent the message to ${to}`, sent: preparedId }, ...extra]);
}

// "Getting ready" log: preparation the rider confirms (e.g. a copy of the
// bike details kept off the phone). Long-lived, and never becomes the
// active log, so it can't pull a flow's entries away.
function logPrep(text) {
  let log = getLogs().find((l) => l.flow === "prep" && !l.practice && !l.closed);
  if (!log) { const was = getActive(); log = createLog("prep", false); setActive(was ? was.id : null); }
  appendEntries(log.id, [{ t: now(), text }]);
}

// The log for a flow if one is already open (no new log).
function existingLogFor(flowId) {
  const a = getActive();
  if (a && a.flow === flowId) return a;
  return getLogs().find((l) => !l.practice && !l.closed && l.flow === flowId
    && Date.now() - Date.parse(l.started) < 30 * 864e5) || null;
}

function appendEntries(logId, entries) {
  saveLogs(getLogs().map((l) => (l.id === logId ? { ...l, entries: [...l.entries, ...entries] } : l)));
}
const now = () => new Date().toISOString();

// Remember where in the flow the rider is, for the resume banner.
function setAt(logId, at) {
  saveLogs(getLogs().map((l) => (l.id === logId ? { ...l, at } : l)));
}

function runBar(log, { urgent = false } = {}) {
  const n = log.entries.length;
  const open = el("a", { href: `#/log/${log.id}`, class: "act" }, "Open log");
  const end = el("button", { type: "button", class: "act" }, log.practice ? "End dry run" : "Close");
  end.addEventListener("click", () => {
    // Leave the flow afterwards: redrawing a flow screen would open a new log.
    if (log.practice) { setActive(null); setDryPending(false); deleteLog(log.id, "#/"); toast("Dry run ended. Nothing was saved."); return; }
    if (!end.dataset.armed) { end.dataset.armed = "1"; end.textContent = "Tap to close log"; return; }
    saveLogs(getLogs().map((l) => (l.id === log.id ? { ...l, closed: true } : l)));
    setActive(null); location.hash = "#/"; toast("Log closed. It's in your Logbook.");
  });
  // On urgent screens: a way out if it was started by mistake. Deletes the log.
  let cancel = null;
  if (urgent && !log.practice) {
    cancel = el("button", { type: "button", class: "act" }, "False alarm");
    cancel.addEventListener("click", () => {
      if (!cancel.dataset.armed) { cancel.dataset.armed = "1"; cancel.textContent = "Tap to delete this log"; return; }
      setActive(null); deleteLog(log.id, "#/"); toast("Cancelled. Nothing was kept.");
    });
  }
  return el("div", { class: `runbar${log.practice ? " practice" : ""}`, role: "status" },
    el("span", { class: "dot", "aria-hidden": "true" }),
    el("span", { class: "runtext" }, log.practice ? `Dry run · ${n}` : `Logging · ${n}`),
    open, end, cancel);
}

// ---- Call button, shared by both phases ----
// Real log: dials and ticks LogCheck. Dry run: never dials, says what would happen.
// Confirm: yes (000) asks in the page first.
function callButton(s, log) {
  const afterCall = (ev) => {
    const check = data.checks.find((c) => c.Id === s.LogCheck);
    const L = log || (check ? openLogFor(s.Flow) : null);
    if (L && L.practice) { ev && ev.preventDefault(); toast(`Dry run: this would ${(s.PhoneLabel || "call").toLowerCase()}. Ticked ✓`); }
    else if (check) toast(`Logged: ${check.Text}`);
    if (L && check) addEntry(L.id, { t: now(), text: check.Text, check: check.Id });
  };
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
      el("div", { class: "sheet-in" }, el("strong", {}, `Call ${s.Phone} now?`),
        el("p", {}, "For police, ambulance or fire in an emergency."), yes, no));
    const close = () => sheet.remove();
    yes.addEventListener("click", (ev) => { afterCall(ev); close(); });
    no.addEventListener("click", close);
    sheet.addEventListener("click", (ev) => { if (ev.target === sheet) close(); });
    document.body.append(sheet);
    yes.focus();
  });
  return b;
}

// Big "Call 000" on the Urgent menu: same confirm as in the flows. Not tied
// to a log; with a dry run armed it never dials.
function call000() {
  if (!dryPending()) return callButton({ Phone: "000", PhoneLabel: "Call 000", Confirm: "yes" }, null);
  const b = el("button", { type: "button", class: "btn call-big" }, "Call 000");
  b.addEventListener("click", () => toast("Dry run: this would ask you to confirm, then call 000."));
  return b;
}

// "Already called": logs a call made outside the app; then shows when.
function alreadyCalled(s, log) {
  if (!s.Phone || !s.LogCheck) return null;
  const check = data.checks.find((c) => c.Id === s.LogCheck);
  if (!check) return null;
  const hit = log && log.entries.find((e) => e.check === check.Id);
  if (hit) return el("p", { class: "called" }, `✓ Logged ${fmtTime(hit.t)}`);
  const b = el("button", { type: "button", class: "act wide" }, "Already called");
  b.addEventListener("click", () => {
    const L = log || openLogFor(s.Flow);
    addEntry(L.id, { t: now(), text: `${check.Text} (logged after)`, check: check.Id });
    toast(`Logged: ${check.Text}`);
  });
  return b;
}

// Quick-capture chips for the node's Checks (rego, witness, photos…).
function captureChips(s, log) {
  const ids = s.Checks || [];
  if (!ids.length) return null;
  const done = new Set(log ? log.entries.map((e) => e.check).filter(Boolean) : []);
  const L = () => log || openLogFor(s.Flow);
  const box = el("textarea", { rows: "2", hidden: "", "aria-label": "Details" });
  const save = el("button", { type: "button", class: "act", hidden: "" }, "Save");
  let pending = null;
  const chips = ids.map((id) => data.checks.find((c) => c.Id === id)).filter(Boolean).map((c) => {
    const label = c.Text.replace(/[:.]?\s*$/, "");
    const b = el("button", { type: "button", class: `chip${done.has(c.Id) ? " on" : ""}` }, done.has(c.Id) ? `✓ ${label}` : label);
    b.addEventListener("click", () => {
      if (c.Ask === "yes") { box.hidden = false; save.hidden = false; box.value = `${c.Text} `; pending = c.Id; box.focus(); }
      else addEntry(L().id, { t: now(), text: c.Text, check: c.Id });
    });
    return b;
  });
  save.addEventListener("click", () => {
    const text = box.value.trim();
    if (text) addEntry(L().id, { t: now(), text, check: pending });
  });
  return el("div", { class: "capture" }, el("h2", {}, "Note it down"), el("div", { class: "chips" }, ...chips), box, save);
}

// ---- Phase "now": one question or action per screen ----
function nowScreen(d, f, node) {
  const log = openLogFor(f.id);
  setAt(log.id, `#/urgent/${f.id}/${node.Id}`);
  const go = (nextId, entryText) => {
    if (entryText) appendEntries(log.id, [{ t: now(), text: entryText, step: node.Id }]);
    location.hash = nextId ? `#/urgent/${f.id}/${nextId}` : `#/after/${f.id}`;
  };
  const head = [el("a", { href: "#/urgent", class: "back" }, "‹ Urgent help"), runBar(getActive() || log, { urgent: true })];

  if (node.Kind === "question") {
    const yes = el("button", { type: "button", class: "btn answer" }, "Yes");
    const no = el("button", { type: "button", class: "act answer" }, "No");
    yes.addEventListener("click", () => go(node.Yes, `${node.Title} Yes`));
    no.addEventListener("click", () => go(node.No, `${node.Title} No`));
    return [...head, el("h1", { class: "q" }, node.Title), el("div", { class: "answers" }, yes, no)];
  }
  if (node.Kind === "end") {
    const next = el("a", { href: `#/after/${f.id}`, class: "btn" }, "What to do next");
    return [...head, el("h1", {}, node.Title), node.Text ? el("p", { class: "lead-sm" }, node.Text) : null, next];
  }
  // action
  const cont = el("button", { type: "button", class: "act wide" }, "Next ›");
  cont.addEventListener("click", () => go(node.Next, null));
  const cur = getActive() || log;
  return [...head,
    el("h1", {}, node.Title),
    node.Text ? el("p", { class: "lead-sm" }, node.Text) : null,
    node.Show === "bike" ? bikeReportBlock(cur) : null,
    node.Phone ? callButton(node, cur) : null,
    alreadyCalled(node, cur),
    node.Url ? el("a", { href: node.Url, class: "act wide", rel: "noopener" }, node.UrlLabel || "More") : null,
    captureChips(node, cur),
    cont,
    el("p", { class: "note" }, "General information, not legal advice. Checked 2 Dec 2026.")];
}

// First screen of the "now" phase: offers a dry run before anything starts.
// Picking an urgent flow is the choice that starts the log: no Start screen,
// straight to the first question (a dry run if one was armed). "False alarm"
// on the run bar deletes it. replace() so Back returns to the Urgent menu.
function nowStart(d, f) {
  const first = d.steps.filter((s) => s.Flow === f.id && s.Phase === "now").sort((a, b) => a.Order - b.Order)[0];
  const active = getActive();
  if (active && active.flow === f.id) { location.replace(active.at || `#/urgent/${f.id}/${first.Id}`); return []; }
  if (dryPending()) { setDryPending(false); createLog(f.id, true); } else openLogFor(f.id);
  location.replace(`#/urgent/${f.id}/${first.Id}`);
  return [];
}

// ---- Phase "after": a tree of tickable items ----
function isDone(log, id) {
  let done = false;
  for (const e of log ? log.entries : []) { if (e.done === id) done = true; if (e.undone === id) done = false; }
  return done;
}

function afterTree(d, f) {
  const log = existingLogFor(f.id);
  if (log) { setActive(log.id); setAt(log.id, `#/after/${f.id}`); }
  const nodes = d.steps.filter((s) => s.Flow === f.id && s.Phase === "after").sort((a, b) => a.Order - b.Order);
  const items = nodes.filter((n) => n.Kind === "item");
  const doneCount = items.filter((n) => isDone(log, n.Id)).length;

  const row = (n) => {
    const done = isDone(log, n.Id);
    const tick = el("button", { type: "button", class: `tick${done ? " on" : ""}`, "aria-pressed": String(done),
      "aria-label": `${done ? "Untick" : "Tick"} ${n.Title}` }, done ? "✓" : "");
    tick.addEventListener("click", () => {
      const l = openLogFor(f.id);
      addEntry(l.id, done ? { t: now(), text: `Not done yet: ${n.Title}`, undone: n.Id } : { t: now(), text: `Done: ${n.Title}`, done: n.Id });
    });
    return el("li", { class: "tree-item" }, tick,
      el("a", { href: `#/after/${f.id}/${n.Id}`, class: `tree-link${done ? " done" : ""}` }, n.Title,
        el("span", { class: "chev", "aria-hidden": "true" }, "›")));
  };

  return [el("a", { href: "#/after", class: "back" }, "‹ After an incident"),
    log ? runBar(log) : null,
    el("h1", {}, f.after),
    deadlineReminders(f.id),
    el("p", { class: "progress" }, `${doneCount} of ${items.length} done`),
    firstGuideQuestion(d, f.id) ? el("a", { href: `#/after/${f.id}/${firstGuideQuestion(d, f.id).Id}`, class: "aftercard guide" },
      el("span", {}, el("strong", {}, "Not sure where to start?"), el("small", {}, "Answer a few questions and we'll point you to the next step.")),
      el("span", { class: "chev", "aria-hidden": "true" }, "›")) : null,
    ...nodes.filter((n) => n.Kind === "group").map((g) => el("section", { class: "tree-group" },
      el("h2", {}, g.Title),
      el("ul", { class: "tree" }, ...nodes.filter((n) => n.Parent === g.Id).map(row)))),
    casesBlock(d, f.id),
    el("p", { class: "note" }, "General information, not legal advice. Checked 2 Dec 2026.")];
}

// Guide answers for this tab, per flow: [{ q, a }]. Kept so the Send screen
// can describe the rider's situation without needing a log.
function getGuide(flowId) {
  try { return JSON.parse(sessionStorage.getItem(`guide:${flowId}`) || "[]"); } catch (e) { return []; }
}
function setGuide(flowId, answers) {
  try { sessionStorage.setItem(`guide:${flowId}`, JSON.stringify(answers)); } catch (e) {}
}

// "Not sure where to start?": a few yes/no/not-sure questions that end at
// the one item to do next. Answers go in the log only if one is open.
function afterQuestion(d, f, q) {
  const active = getActive();
  const log = active && active.flow === f.id ? active : null;
  const first = firstGuideQuestion(d, f.id);
  const go = (target, answer) => {
    if (log) appendEntries(log.id, [{ t: now(), text: `${q.Title} ${answer}`, step: q.Id }]);
    const before = first && first.Id === q.Id ? [] : getGuide(f.id).filter((x) => x.q !== q.Title);
    setGuide(f.id, [...before, { q: q.Title, a: answer }]);
    location.hash = `#/after/${f.id}/${target}`;
  };
  const yes = el("button", { type: "button", class: "btn answer" }, "Yes");
  const no = el("button", { type: "button", class: "act answer" }, "No");
  const unsure = el("button", { type: "button", class: "act answer" }, "Not sure");
  yes.addEventListener("click", () => go(q.Yes, "Yes"));
  no.addEventListener("click", () => go(q.No, "No"));
  unsure.addEventListener("click", () => go(q.Unsure || q.No, "Not sure"));
  return [el("a", { href: `#/after/${f.id}`, class: "back" }, "‹ All items"),
    log ? runBar(log) : null,
    el("p", { class: "note" }, "Not sure where to start?"),
    el("h1", { class: "q" }, q.Title),
    q.Text ? el("p", { class: "lead-sm" }, q.Text) : null,
    el("div", { class: "answers" }, yes, no, unsure)];
}

function firstGuideQuestion(d, flowId) {
  return d.steps.filter((s) => s.Flow === flowId && s.Phase === "after" && s.Kind === "question")
    .sort((a, b) => a.Order - b.Order)[0] || null;
}

// "Have ready": what the claim or application will ask for, from its source.
function readyList(n) {
  const items = n.Ready || [];
  if (!items.length) return null;
  return el("section", { class: "ready" }, el("h2", {}, "Have ready"),
    el("ul", { class: "tips" }, ...items.map((x) => el("li", {}, x))),
    n.ReadySource ? el("p", { class: "note" }, "From ", el("a", { href: n.ReadySource, rel: "noopener" }, "the official page"), ".") : null);
}

// Published cases for this flow, folded away under "Real cases".
function casesBlock(d, flowId) {
  const cases = d.cases.filter((c) => c.Flow === flowId);
  if (!cases.length) return null;
  return el("section", { class: "cases" }, el("h2", {}, "Real cases"),
    el("p", { class: "note" }, "Published cases, in our words. Every case turns on its own facts; this isn't legal advice."),
    ...cases.map((c) => el("details", { class: "case" },
      el("summary", {}, c.Title),
      el("p", {}, c.Summary),
      el("p", {}, el("strong", {}, "What it shows: "), c.Lesson),
      el("p", { class: "note" }, el("a", { href: c.Source, rel: "noopener" }, "Source"), ` · ${c.Date}`))));
}

function afterItem(d, f, n) {
  // Reading doesn't start a log; doing something here does.
  const log = existingLogFor(f.id);
  if (log) { setActive(log.id); setAt(log.id, `#/after/${f.id}/${n.Id}`); }
  const done = isDone(log, n.Id);
  const mark = el("button", { type: "button", class: done ? "act wide" : "btn" }, done ? "✓ Done (tap to undo)" : "Mark as done");
  mark.addEventListener("click", () => addEntry(openLogFor(f.id).id, done
    ? { t: now(), text: `Not done yet: ${n.Title}`, undone: n.Id } : { t: now(), text: `Done: ${n.Title}`, done: n.Id }));
  return [el("a", { href: `#/after/${f.id}`, class: "back" }, "‹ All items"),
    log ? runBar(log) : null,
    el("h1", {}, n.Title),
    n.Text ? el("p", { class: "lead-sm" }, n.Text) : null,
    n.Phone ? callButton(n, log) : null,
    alreadyCalled(n, log),
    n.Url ? el("a", { href: n.Url, class: "act wide", rel: "noopener" }, n.UrlLabel || "More") : null,
    readyList(n),
    captureChips(n, log),
    mark,
    el("a", { href: log ? `#/send/item/${f.id}/${n.Id}/${log.id}` : `#/send/item/${f.id}/${n.Id}`, class: "act wide" },
      "Ask the Hub or union for help with this"),
    el("p", { class: "note" }, "General information, not legal advice. Checked 2 Dec 2026.")];
}

// Logs that aren't a flow: no resume banner, no countdown.
const NOTE_LOGS = { general: "Messages sent", prep: "Getting ready" };
const isNoteLog = (f) => f in NOTE_LOGS;

// ---- Resume banner on every other screen while a log is open ----
function openLog() {
  const a = getActive();
  if (a && !isNoteLog(a.flow)) return a;
  return getLogs().find((l) => !l.practice && !l.closed && !isNoteLog(l.flow)
    && Date.now() - Date.parse(l.started) < 30 * 864e5) || null;
}

function resumeBanner() {
  const log = openLog();
  if (!log || isNoteLog(log.flow)) return null; // no flow to resume
  const f = flowById(log.flow);
  const to = log.at || (hasNow(log.flow) ? `#/urgent/${log.flow}` : `#/after/${log.flow}`);
  return el("a", { href: to, class: `resume${log.practice ? " practice" : ""}` },
    el("span", { class: "dot", "aria-hidden": "true" }),
    el("span", { class: "runtext" }, `${log.practice ? "Dry run" : "Your log"}: ${f ? f.label : "Log"} · ${log.entries.length}`),
    el("span", { class: "resume-go" }, "Resume ›"));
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
    el("p", { class: "note" }, "Made on Wurundjeri and Boonwurrung Country of the Eastern Kulin Nation."),
    el("p", { class: "note" }, el("a", { href: "#/review" }, "For reviewers: flows and data"))];
}

// ---- Day/night toggle: click -> save choice -> apply. ----

function isDark() {
  const t = document.documentElement.dataset.theme;
  return t ? t === "dark" : matchMedia("(prefers-color-scheme: dark)").matches;
}

function drawThemeButton() {
  const b = document.getElementById("theme");
  b.textContent = isDark() ? "Day mode" : "Night mode";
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

// A dry run the rider has asked for but not started yet: home shows the
// Urgent help button glowing, and the next flow they start is a dry run.
function dryPending() { try { return sessionStorage.getItem("dryPending") === "1"; } catch (e) { return false; } }
function setDryPending(on) {
  try { on ? sessionStorage.setItem("dryPending", "1") : sessionStorage.removeItem("dryPending"); } catch (e) {}
}
function askDryRun() {
  setDryPending(true);
  if (location.hash && location.hash !== "#/") location.hash = "#/";
  else { render(data); window.scrollTo(0, 0); }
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
  // Countdown start: today for "auto" deadlines; left blank for "manual" ones until the rider enters it.
  const rule = data.deadlines.find((x) => x.Flow === flow);
  const from = rule && rule.Start === "manual" ? null : localDate(new Date());
  const log = { id: String(Date.now()), flow, started: now, from, practice,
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
const flowLabel = (f) => (NOTE_LOGS[f] || (FLOWS.find((x) => x.id === f) || {}).label || "Log");

function logAsText(log) {
  const rule = data.deadlines.find((x) => x.Flow === log.flow);
  return [`${log.practice ? "DRY RUN ONLY, NOT A REAL RECORD. " : ""}${flowLabel(log.flow)} — log`,
    ...(rule && log.from ? [`${rule.From}: ${fmtDay(log.from)}`] : []), ...log.entries.map((e) =>
    `${fmtTime(e.t)}: ${e.text}${e.lat ? ` (location ${e.lat.toFixed(5)}, ${e.lon.toFixed(5)} ${mapHref(e)})` : ""}`),
  ].join("\n");
}

// Open deadlines (not practice, not passed), optionally for one flow.
function deadlineReminders(flowId) {
  const due = getLogs().filter((l) => !l.practice && (!flowId || l.flow === flowId))
    .map((l) => ({ l, dl: deadlineFor(l) }))
    .filter((x) => x.dl && x.dl.left >= 0 && (!x.dl.rule.Remind || x.dl.left <= Number(x.dl.rule.Remind)));
  if (!due.length) return null;
  return el("div", {}, ...due.map(({ l, dl }) => el("a", { href: `#/log/${l.id}`, class: `deadline${dl.left <= 7 ? " soon" : ""}` },
    el("strong", {}, `${dl.left} day${dl.left === 1 ? "" : "s"} left`),
    el("span", {}, `${dl.rule.Title} by ${fmtDay(dl.due)}. Open your log.`))));
}

// Note shown while a dry run is waiting to start, with a way out.
function dryNote(text) {
  const cancel = el("button", { type: "button", class: "act" }, "Cancel");
  cancel.addEventListener("click", () => {
    setDryPending(false);
    if (location.hash && location.hash !== "#/") location.hash = "#/"; else render(data);
    toast("Dry run cancelled.");
  });
  return el("div", { class: "practice drynote", role: "status" }, el("strong", {}, "Dry run"), el("span", {}, text),
    el("div", { class: "acts" }, cancel));
}

// Home card: open the latest log (or the Logbook), or start a dry run.
function logList() {
  const logs = getLogs();
  return [back(), el("h1", {}, "Logbook"),
    el("p", { class: "note" }, "What happened, with times. Saved on this phone only."),
    logs.length ? null : el("div", { class: "empty" },
      el("p", {}, "No logs yet. A log starts when you use ", el("a", { href: "#/urgent" }, "Urgent help"),
        " or act on something in ", el("a", { href: "#/after" }, "After an incident"), "."),
      el("p", {}, el("a", { href: "#/dryrun" }, "Try a dry run"), ": calls won't dial and nothing counts.")),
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
    if (!log.from) fromField = el("div", {}, fromField, el("p", { class: "note" }, `Only if it applies. Enter the date to start the ${rule.Days}-day countdown.`));
  }

  let practiceBar = null;
  if (log.practice) {
    const end = el("button", { type: "button", class: "act" }, "End dry run and delete");
    end.addEventListener("click", () => { setActive(null); setDryPending(false); deleteLog(log.id, "#/"); toast("Dry run ended. Nothing was saved."); });
    const real = el("button", { type: "button", class: "act" }, "Start a real log");
    real.addEventListener("click", () => { saveLogs(getLogs().filter((l) => l.id !== log.id)); startLog(log.flow, false, true); });
    practiceBar = el("div", { class: "practice" },
      el("strong", {}, "Dry run"),
      el("span", {}, "Try the buttons. Calls won't dial, nothing here is a real record, and it won't set reminders."),
      el("div", { class: "acts" }, end, real));
  }

  let reopen = null;
  if (log.closed) {
    reopen = el("button", { type: "button", class: "act" }, "Reopen this log");
    reopen.addEventListener("click", () => {
      saveLogs(getLogs().map((l) => (l.id === log.id ? { ...l, closed: false } : l)));
      setActive(log.id); render(data, { keepScroll: true });
    });
  }
  return [el("a", { href: "#/log", class: "back" }, "‹ Logbook"),
    practiceBar,
    log.closed ? el("div", { class: "practice" }, el("strong", {}, "Closed"), el("span", {}, "This log is closed."), el("div", { class: "acts" }, reopen)) : null,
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
      e.prepared && !log.entries.some((x) => x.sent === e.prepared) ? (() => {
        const b = el("button", { type: "button", class: "act small" }, "I've sent this");
        const r = data.recipients.find((x) => x.Name === e.to);
        b.addEventListener("click", () => { markSent(log.id, e.prepared, e.to, (r && r.Ticks) || []); render(data, { keepScroll: true }); });
        return b;
      })() : null,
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
    el("strong", {}, "Install this app: opens in one tap, even with no signal"),
    how ? el("p", { class: "how" }, how) : null,
    el("div", { class: "acts" }, go, later),
    el("details", {}, el("summary", {}, "Why?"),
      el("ul", {},
        el("li", {}, "Start a log fast if something happens on a shift"),
        el("li", {}, "Your logs and saved items are less likely to be cleared by the browser"))));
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
    const kind = ctx.log.flow === "hurt" ? "Urgent – hurt or crash" : ctx.log.flow === "theft" ? "Bike stolen" : ctx.log.flow === "order" ? "Order stolen" : "Deactivated or underpaid";
    const due = dl && dl.left >= 0 ? ` – ${dl.left} days left` : "";
    return `${ctx.log.practice ? "[DRY RUN] " : ""}[${kind}${due}] Help needed`;
  }
  if (ctx.item) return `[${ctx.flow.after}]`;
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
  if (ctx.item) {
    lines.push("", `I'm asking about: ${ctx.item.Title}`);
    if (ctx.answers && ctx.answers.length) lines.push("", "My situation:", ...ctx.answers.map((x) => `- ${x.q} ${x.a}`));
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
    const sel = el("select", {}, ...opts.map((o) => el("option", { value: o }, o || "(choose)")));
    if (value) sel.value = value;
    return sel;
  };

  const name = el("input", { type: "text", autocomplete: "given-name", value: me.name || "" });
  const contact = el("input", { type: "text", autocomplete: "tel", value: me.contact || "" });
  const lang = el("input", { type: "text", placeholder: "e.g. English, 中文", value: me.lang || "" });
  const platform = select(["", ...PLATFORMS], me.platform || "");
  const need = select(NEEDS_FROM_ORG, ctx.log || ctx.item ? NEEDS_FROM_ORG[1] : NEEDS_FROM_ORG[2]);
  const message = el("textarea", { rows: "4", placeholder: "In your own words…" });
  const remember = el("input", { type: "checkbox" });
  remember.checked = Boolean(me.name || me.contact);
  const preview = el("pre", { class: "preview", "aria-live": "polite" });

  // Who it's for: decides the To line, greeting, subject tag and send action.
  const whoName = `who-${Date.now()}`;
  // Orgs suggested for this item or flow come first, marked "Suggested".
  const keys = [ctx.item && ctx.item.Id, ctx.flow && ctx.flow.id, ctx.log && ctx.log.flow].filter(Boolean);
  const isSuggested = (r) => (r.Suggest || []).some((k) => keys.includes(k));
  const ordered = [...data.recipients.filter(isSuggested), ...data.recipients.filter((r) => !isSuggested(r))];
  const whoOpts = [...ordered.map((r) => ({ id: r.Id, label: r.Name, note: r.Note, suggested: isSuggested(r) })),
    { id: "", label: "Someone else", note: "Share or copy to any app" }];
  const radio = (o, i) => el("label", { class: "radio" },
    el("input", { type: "radio", name: whoName, value: o.id, ...(i === 0 ? { checked: "" } : {}) }),
    el("span", {}, el("strong", {}, o.label, o.suggested ? el("em", { class: "sugg" }, "Suggested") : null),
      el("small", {}, o.note || "")));
  // The first (suggested) option shows; the rest open with "Send to someone else".
  const more = el("div", { class: "who-more", hidden: "" }, ...whoOpts.slice(1).map((o, i) => radio(o, i + 1)));
  const moreBtn = el("button", { type: "button", class: "linkish who-toggle", "aria-expanded": "false" }, "Send to someone else");
  moreBtn.addEventListener("click", () => {
    more.hidden = !more.hidden;
    moreBtn.setAttribute("aria-expanded", String(!more.hidden));
    moreBtn.textContent = more.hidden ? "Send to someone else" : "Hide other options";
  });
  const who = el("fieldset", { class: "who" }, el("legend", {}, "Who is this for?"), radio(whoOpts[0], 0), moreBtn, more);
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
    // Ticked: keep My details in step with this form. Unticked: leave My details alone.
    if (remember.checked) saveMe({ ...getMe(), name: f.name, contact: f.contact, lang: f.lang, platform: f.platform });
  };
  who.addEventListener("change", draw);
  for (const x of [name, contact, lang, platform, need, message, remember]) {
    x.addEventListener("input", draw); x.addEventListener("change", draw);
  }

  const copyText = async () => {
    try { await navigator.clipboard.writeText(preview.textContent); return true; } catch (e) { return false; }
  };

  const sendBtn = el("button", { type: "button", class: "btn" });
  const callLink = el("a", { class: "act wide", hidden: "" });
  const drawSend = () => {
    const r = recipient();
    sendBtn.textContent = !r ? "Share…" : r.Kind === "email" ? `Email ${r.Name}` : `Copy and open ${r.Name} form`;
    sendBtn.hidden = false;
    callLink.hidden = !(r && r.Phone);
    if (r && r.Phone) { callLink.href = `tel:${r.Phone}`; callLink.textContent = `Or call ${r.Name.replace(/\s*\(.*\)$/, "")}`; }
  };
  // Sending from a log adds an entry (and ticks any checklist items the
  // organisation covers). We can't see the other app, so it says "opened".
  // Two log moments. "Prepared": when the message is generated (Send, Copy,
  // Share). "Sent": only when the rider confirms they sent it, because the
  // other app can't be seen. With no log yet, preparing starts one (for the
  // item's flow, or a "Messages sent" log) and records the situation first.
  let lastPrepared = null; // { logId, id, to, ticks }
  const sentCard = el("div", { class: "sentcard", hidden: "" });
  const logSend = (how, r) => {
    let log = ctx.log ? getLogs().find((l) => l.id === ctx.log.id) : null;
    const t = new Date().toISOString();
    const first = [];
    if (!log) {
      log = openLogFor(ctx.flow ? ctx.flow.id : "general");
      if (ctx.item) first.push({ t, text: `Asking about: ${ctx.item.Title}`, step: ctx.item.Id });
      if (ctx.topic) first.push({ t, text: `Question about: ${ctx.topic.label}` });
      for (const x of ctx.answers || []) first.push({ t, text: `${x.q} ${x.a}` });
      ctx.log = log; // later actions on this screen add to the same log
    }
    const to = r ? r.Name : "someone";
    const id = `${t}-${Math.random().toString(36).slice(2, 6)}`;
    appendEntries(log.id, [...first, { t, text: `Prepared a message for ${to} (${how})`, prepared: id, to }]);
    lastPrepared = { logId: log.id, id, to, ticks: (r && r.Ticks) || [] };
    drawSentCard();
  };
  const drawSentCard = () => {
    if (!lastPrepared) return;
    const yes = el("button", { type: "button", class: "btn" }, "Yes, I sent it");
    const later = el("button", { type: "button", class: "act" }, "Not yet");
    yes.addEventListener("click", () => {
      markSent(lastPrepared.logId, lastPrepared.id, lastPrepared.to, lastPrepared.ticks);
      sentCard.replaceChildren(el("p", { class: "called" }, `✓ Logged as sent to ${lastPrepared.to}`));
    });
    later.addEventListener("click", () => {
      sentCard.replaceChildren(el("p", { class: "note" }, "OK. When you've sent it, tap \"I've sent this\" in your log."));
    });
    sentCard.hidden = false;
    sentCard.replaceChildren(el("strong", {}, `Did you send it to ${lastPrepared.to}?`),
      el("p", { class: "note" }, "We can't see the other app, so tell us once it's gone."),
      el("div", { class: "acts" }, yes, later));
  };

  sendBtn.addEventListener("click", async () => {
    const r = recipient();
    const subject = subjectFor(ctx, r);
    const body = buildMessage(ctx, current(), r);
    if (r) logSend(r.Kind === "email" ? "opened your email app" : "copied, opened their contact form", r);
    else logSend("shared", null);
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
    logSend("shared", recipient());
    try {
      if (navigator.share) await navigator.share({ title: subjectFor(ctx, recipient()), text: preview.textContent });
      else toast((await copyText()) ? "Copied" : "Couldn't copy");
    } catch (e) {}
  });
  const copy = el("button", { type: "button", class: "act" }, "Copy");
  copy.addEventListener("click", async () => {
    const ok = await copyText();
    if (ok) logSend("copied", recipient());
    toast(ok ? "Copied" : "Couldn't copy");
  });

  const title = ctx.log ? "Send this log" : ctx.item ? "Ask for help with this" : ctx.topic ? `Ask about ${ctx.topic.label}` : "Send a message";
  const backTo = ctx.log ? `#/log/${ctx.log.id}` : ctx.item ? `#/after/${ctx.flow.id}/${ctx.item.Id}` : ctx.topic ? `#/${ctx.topic.id}` : "#/";
  const nodes = [el("a", { href: backTo, class: "back" }, "‹ Back"),
    el("h1", {}, title),
    el("p", { class: "lead-sm" }, "Fill this in so staff have what they need. Nothing is sent until you press send in the next app."),
    who,
    field("First name", name), field("Best phone or WhatsApp", contact), field("Language you prefer", lang),
    field("Platform", platform), field("What you need", need), field("What happened, or your question", message),
    el("label", { class: "check" }, remember, "Save these to My details on this phone"),
    el("h2", {}, "Preview"), preview,
    sendBtn, callLink, sentCard,
    el("div", { class: "acts" }, share, copy),
    el("p", { class: "note" }, "Share sends it to any app: email, SMS, WhatsApp to one person. Don't post logs in group chats: they include personal details.")];
  draw();
  return nodes;
}

// ---- My bike: details kept on this phone, used to fill a theft report ----
const BIKE_FIELDS = [
  ["make", "Make"], ["model", "Model"], ["colour", "Colour"], ["serial", "Serial number"],
  ["mark", "Your own code marked on it"], ["notes", "Anything else that identifies it"],
];
function getBike() {
  try { return JSON.parse(localStorage.getItem("bike") || "{}"); } catch (e) { return {}; }
}
function saveBike(b) {
  try { localStorage.setItem("bike", JSON.stringify(b)); } catch (e) {}
}
const bikeAsText = (b) => ["Stolen bicycle", ...BIKE_FIELDS.filter(([k]) => b[k]).map(([k, label]) => `${label}: ${b[k]}`)].join("\n");

// My details: the rider (used to fill Send) and their bike (used to fill a
// theft report). Saved on this phone as they type.
function detailsView(d) {
  const me = getMe();
  const meField = (k, label, attrs = {}) => {
    const inp = el("input", { type: "text", value: me[k] || "", ...attrs });
    inp.addEventListener("input", () => saveMe({ ...getMe(), [k]: inp.value.trim() }));
    return el("label", { class: "field" }, el("span", {}, label), inp);
  };
  const plat = el("select", {}, ...["", ...PLATFORMS].map((o) => el("option", { value: o }, o || "(choose)")));
  plat.value = me.platform || "";
  plat.addEventListener("change", () => saveMe({ ...getMe(), platform: plat.value }));

  const b = getBike();
  const bikeInputs = BIKE_FIELDS.map(([k, label]) => {
    const inp = el("input", { type: "text", value: b[k] || "" });
    inp.addEventListener("input", () => { saveBike({ ...getBike(), [k]: inp.value.trim() }); });
    return el("label", { class: "field" }, el("span", {}, label), inp);
  });
  const clear = el("button", { type: "button", class: "act danger" }, "Clear my details");
  clear.addEventListener("click", () => {
    if (!clear.dataset.armed) { clear.dataset.armed = "1"; clear.textContent = "Tap again to clear"; return; }
    saveMe({}); saveBike({}); render(data); toast("Cleared");
  });
  return [back(), el("h1", {}, "My details"),
    el("p", { class: "lead-sm" }, "Fill these in once, so messages and reports take a minute. Kept on this phone only; saved as you type."),
    el("h2", { id: "me" }, "Me"),
    meField("name", "First name", { autocomplete: "given-name" }),
    meField("contact", "Best phone or WhatsApp", { autocomplete: "tel", inputmode: "tel" }),
    meField("lang", "Language you prefer", { placeholder: "e.g. English, 中文" }),
    el("label", { class: "field" }, el("span", {}, "Main platform"), plat),
    el("h2", { id: "bike" }, "My bike"),
    ...bikeInputs,
    el("p", { class: "note" }, "Tip: also keep a photo of your bike in your camera roll."),
    offPhoneSection(),
    el("h3", {}, "Be ready"),
    el("ul", { class: "tips" }, ...d.tips.sort((x, y) => x.Order - y.Order).map((t) => el("li", {}, t.Text))),
    el("p", { class: "note" }, "From ", el("a", { href: "https://www.police.vic.gov.au/bike-theft", rel: "noopener" }, "Victoria Police: bike theft"), ", checked 2 Dec 2026."),
    el("div", { class: "acts" }, clear)];
}

// Keep a copy of the bike details somewhere other than this phone: print a
// card (or save as PDF), send them to yourself, or use the police form.
const POLICE_FORM = "https://www.police.vic.gov.au/sites/default/files/2019-01/VP-Bicycle-Security-Brochure-2016_0.pdf";

// Only the rider can say a copy exists (we can't see the printer or their
// inbox), so it's marked, and logged, when they confirm.
const COPY_HOW = { printed: "printed", sent: "sent to myself", written: "written down" };
function markCopied(how) {
  saveBike({ ...getBike(), copiedAt: new Date().toISOString(), copiedHow: how });
  const b = getBike();
  logPrep(`Confirmed a copy of my bike details is kept off this phone (${COPY_HOW[how]})`
    + (b.serial ? `. Serial: ${b.serial}` : ""));
}

function printCard() {
  const b = getBike();
  const me = getMe();
  const row = (label, v) => el("tr", {}, el("th", {}, label), el("td", {}, v || " "));
  return el("div", { class: "printcard", "aria-hidden": "true" },
    el("h2", {}, "My bike: keep this at home"),
    el("table", {}, ...BIKE_FIELDS.map(([k, label]) => row(label, b[k])),
      row("Owner", [me.name, me.contact].filter(Boolean).join(", "))),
    el("p", {}, "If it's stolen, report it to police as soon as you can: Police Assistance Line 131 444, ",
      "or online at police.vic.gov.au. In an emergency call 000. Tell them where and when it was parked, ",
      "and its make, model, colour and serial number."),
    el("p", { class: "small" }, `Printed from Gig Workers Help, ${fmtDay(localDate(new Date()))}. Attach a photo of the bike.`));
}

function offPhoneSection() {
  const b = getBike();
  const has = BIKE_FIELDS.some(([k]) => b[k]);
  const print = el("button", { type: "button", class: "act" }, "Print or save as PDF");
  print.addEventListener("click", () => {
    document.querySelectorAll(".printcard").forEach((x) => x.remove());
    document.body.append(printCard());
    window.print();
  });
  const send = el("button", { type: "button", class: "act" }, "Send to myself");
  send.addEventListener("click", async () => {
    const text = `${bikeAsText(getBike()).replace("Stolen bicycle", "My bike")}\n\nIf stolen: Police Assistance Line 131 444, or report online. Emergency: 000.`;
    try {
      if (navigator.share) await navigator.share({ title: "My bike details", text });
      else { await navigator.clipboard.writeText(text); toast("Copied. Paste it into an email to yourself."); }
    } catch (e) {}
  });
  const confirm = (how, label) => {
    const btn = el("button", { type: "button", class: "chip" }, label);
    btn.addEventListener("click", () => { markCopied(how); render(data, { keepScroll: true }); toast("Logged. Keep that copy somewhere safe."); });
    return btn;
  };
  const done = b.copiedAt
    ? el("p", { class: "called" }, `✓ Copy ${COPY_HOW[b.copiedHow] || b.copiedHow} ${fmtTime(b.copiedAt)}. Logged.`)
    : has ? el("div", { class: "gotcopy" }, el("p", {}, el("strong", {}, "Got a copy?"), " Tick when you have one:"),
      el("div", { class: "acts" }, confirm("printed", "Yes, printed"), confirm("sent", "Yes, sent to myself"), confirm("written", "Yes, wrote it down")))
    : null;
  return el("section", { class: "offphone" },
    el("h3", {}, "Keep a copy off your phone"),
    el("p", {}, "If your phone is lost or stolen too, these details go with it. Print them or write them down, and keep a copy at home."),
    has ? el("div", { class: "acts" }, print, send) : el("p", { class: "note" }, "Fill in your bike details above first."),
    done,
    el("p", { class: "note" }, "Prefer pen and paper? ", el("a", { href: POLICE_FORM, rel: "noopener" }, "Victoria Police's bicycle security brochure"), " has a record form to fill in."));
}

// On the theft report step: the saved details, ready to read out or copy.
function bikeReportBlock(log) {
  const b = getBike();
  const has = BIKE_FIELDS.some(([k]) => b[k]);
  if (!has) {
    return el("div", { class: "bikebox" }, el("strong", {}, "No bike details saved"),
      el("span", {}, "Add what you know now: make, model, colour, serial number."),
      el("a", { href: "#/details", class: "act" }, "Add bike details"));
  }
  const where = log && [...log.entries].reverse().find((e) => e.check === "theft-where");
  const text = bikeAsText(b) + (where ? `\n${where.text}` : "");
  const copy = el("button", { type: "button", class: "act" }, "Copy details");
  copy.addEventListener("click", async () => {
    try { await navigator.clipboard.writeText(text); toast("Copied. Paste into the online report."); } catch (e) { toast("Couldn't copy"); }
  });
  return el("div", { class: "bikebox" }, el("strong", {}, "Your bike"),
    el("pre", { class: "preview" }, text),
    el("div", { class: "acts" }, copy, el("a", { href: "#/details", class: "act" }, "Edit")));
}

// ---- Review page (#/review): every flow as a tree, with each node's Id and
// its line in data/urgent.rec, so reviewers can find it. Not linked from
// home; reached from About. ----
const REPO_FILE = "https://github.com/mofosyne/gigworkers-hub/blob/main/";
const REPO_EDIT = "https://github.com/mofosyne/gigworkers-hub/edit/main/";

// Every data file, for reviewers to download and edit (plain text recfiles).
const DATA_FILES = [
  ["urgent.rec", "Urgent and after-incident flows: steps, checklist items, deadlines"],
  ["triage.rec", "Home \"Not sure?\" questions"],
  ["faq.rec", "Common questions and answers"],
  ["recipients.rec", "Who messages can go to (Hub, TWU, TAC, Fair Work)"],
  ["links.rec", "Topic page links"],
  ["cases.rec", "Real cases shown on the after pages"],
  ["bike.rec", "My bike tips"],
  ["hub.rec", "Hub contact channels and busy times"],
  ["toilets.rec", "Toilets near me"],
  ["map.rec", "Community map data"],
  ["facilities.rec", "Universities, TAFEs and study spaces"],
];

// ---- Story map: nodes drawn as boxes and arrows, left to right from the
// roots. Columns are steps from a root (shortest path); arrows that go back
// loop underneath, arrows within a column bulge to the right. Tap a box for
// its details. Read only: the data file is still what you edit.
//   key: unique id for this map; roots: first ids; get(id) -> node;
//   edges(n) -> [[targetId, label, cls]]; details(n) -> panel contents.
//   tree: true puts each root beside its first child (group -> items). ----
// Bigger boxes on a computer screen, where there's room for the full text.
const MAP = matchMedia("(min-width: 900px)").matches
  ? { w: 232, h: 104, gx: 68, gy: 28, pad: 16 }
  : { w: 168, h: 76, gx: 56, gy: 22, pad: 12 };
const LINKS = [["Yes", "Yes"], ["No", "No"], ["Unsure", "Not sure"], ["Next", "Next"]];
const linkEdges = (n) => LINKS.filter(([k]) => n[k]).map(([k, label]) => [n[k], label, `e-${k}`]);

function storyMap({ key, roots, get, edges, details, tree = false }) {
  const col = new Map(roots.map((r) => [r, 0]));
  const order = [...roots];
  for (let i = 0; i < order.length; i++) {
    const n = get(order[i]);
    for (const [t] of n ? edges(n) : []) if (!col.has(t)) { col.set(t, col.get(order[i]) + 1); order.push(t); }
  }
  const rows = new Map(), pos = new Map();
  const place = (id, c) => {
    const r = rows.get(c) || 0;
    rows.set(c, r + 1);
    pos.set(id, { x: MAP.pad + c * (MAP.w + MAP.gx), y: MAP.pad + r * (MAP.h + MAP.gy) });
  };
  if (tree) {
    // Each root sits level with its first child; children stack down the next column.
    let row = 0;
    for (const r of roots) {
      const kids = edges(get(r)).map(([t]) => t).filter((t) => col.get(t) === 1);
      pos.set(r, { x: MAP.pad, y: MAP.pad + row * (MAP.h + MAP.gy) });
      kids.forEach((k, i) => pos.set(k, { x: MAP.pad + MAP.w + MAP.gx, y: MAP.pad + (row + i) * (MAP.h + MAP.gy) }));
      row += Math.max(1, kids.length);
    }
    rows.set(0, row);
  } else for (const id of order) place(id, col.get(id));
  const cols = Math.max(...col.values()) + 1;
  const maxRows = Math.max(...rows.values(), 1);
  const back = order.some((id) => { const n = get(id); return n && edges(n).some(([t]) => pos.get(t) && pos.get(t).x < pos.get(id).x); });
  const W = MAP.pad * 2 + cols * MAP.w + (cols - 1) * MAP.gx + MAP.gx;
  const H = MAP.pad * 2 + maxRows * MAP.h + (maxRows - 1) * MAP.gy + (back ? 40 : 0);

  const ns = "http://www.w3.org/2000/svg";
  const mk = (tag, attrs) => { const e = document.createElementNS(ns, tag); for (const [k, v] of Object.entries(attrs)) e.setAttribute(k, v); return e; };
  const svg = mk("svg", { width: W, height: H, class: "smap-edges", "aria-hidden": "true" });
  const marker = mk("marker", { id: `arr-${key}`, viewBox: "0 0 10 10", refX: "9", refY: "5", markerWidth: "7", markerHeight: "7", orient: "auto-start-reverse" });
  marker.append(mk("path", { d: "M0,0 L10,5 L0,10 z", class: "smap-head" }));
  const defs = mk("defs", {}); defs.append(marker); svg.append(defs);
  for (const id of order) {
    const n = get(id), a = pos.get(id);
    if (!n || !a) continue;
    // Several answers to the same box share one arrow ("Yes / Not sure").
    const merged = [];
    for (const [t, label, cls] of edges(n)) {
      const m = merged.find((x) => x[0] === t);
      if (m) { m[1] = [m[1], label].filter(Boolean).join(" / "); m[2] = "e-Multi"; } else merged.push([t, label, cls]);
    }
    for (const [t, label, cls] of merged) {
      const b = pos.get(t);
      if (!b) continue;
      let d, lx, ly;
      if (b.x > a.x) {
        const x1 = a.x + MAP.w, y1 = a.y + MAP.h / 2, x2 = b.x, y2 = b.y + MAP.h / 2, mx = (x1 + x2) / 2;
        d = `M${x1},${y1} C${mx},${y1} ${mx},${y2} ${x2},${y2}`;
        const t = 0.3, u = 1 - t; // point on the curve near its start
        lx = u * u * u * x1 + 3 * u * u * t * mx + 3 * u * t * t * mx + t * t * t * x2;
        ly = u * u * u * y1 + 3 * u * u * t * y1 + 3 * u * t * t * y2 + t * t * t * y2 - 5;
      } else if (b.x === a.x) {
        const x = a.x + MAP.w, y1 = a.y + MAP.h * 0.7, y2 = b.y + MAP.h * 0.3, bx = x + MAP.gx * 0.8;
        d = `M${x},${y1} C${bx},${y1} ${bx},${y2} ${x},${y2}`; lx = x + MAP.gx * 0.62; ly = (y1 + y2) / 2 + 4;
      } else {
        const x1 = a.x + MAP.w / 2, y1 = a.y + MAP.h, x2 = b.x + MAP.w / 2, y2 = b.y + MAP.h, low = H - 10;
        d = `M${x1},${y1} C${x1},${low} ${x2},${low} ${x2},${y2}`; lx = (x1 + x2) / 2; ly = low - 4;
      }
      svg.append(mk("path", { d, class: `smap-edge ${cls || ""}`, "marker-end": `url(#arr-${key})` }));
      if (label) { const tx = mk("text", { x: lx, y: ly, class: "smap-label", "text-anchor": "middle" }); tx.textContent = label; svg.append(tx); }
    }
  }

  const panel = el("div", { class: "smap-panel", "aria-live": "polite" }, el("p", { class: "note" }, "Tap a box to see its details."));
  const boxes = order.map((id) => {
    const n = get(id), p = pos.get(id);
    const b = el("button", { type: "button", class: `smap-box k-${n ? n.Kind : "missing"}`, "data-id": id,
      style: `left:${p.x}px;top:${p.y}px;width:${MAP.w}px;height:${MAP.h}px` },
      el("small", {}, id), el("span", {}, n ? n.Title || n.Question || id : `Missing: ${id}`));
    if (n) b.addEventListener("click", () => {
      panel.replaceChildren(...details(n).filter(Boolean));
      boxes.forEach((x) => x.classList.toggle("on", x === b));
    });
    return b;
  });
  const scroller = el("div", { class: "smap-scroll", tabindex: "0", "aria-label": `Story map: ${key}` },
    el("div", { class: "smap-canvas", style: `width:${W}px;height:${H}px` }, svg, ...boxes));
  // Desktop: drag the background to pan (touch already scrolls).
  scroller.addEventListener("pointerdown", (e) => {
    if (e.pointerType !== "mouse" || e.target.closest(".smap-box")) return;
    const x0 = e.clientX, y0 = e.clientY, l0 = scroller.scrollLeft, t0 = scroller.scrollTop;
    scroller.classList.add("panning");
    const move = (ev) => { scroller.scrollLeft = l0 - (ev.clientX - x0); scroller.scrollTop = t0 - (ev.clientY - y0); };
    const up = () => { scroller.classList.remove("panning"); removeEventListener("pointermove", move); removeEventListener("pointerup", up); };
    addEventListener("pointermove", move); addEventListener("pointerup", up);
  });
  return el("div", { class: "smap" }, scroller, panel);
}

const mapKey = () => el("p", { class: "smap-key" },
  el("span", { class: "key k-question" }, "Question"), el("span", { class: "key k-action" }, "Action or item"),
  el("span", { class: "key k-end" }, "End or group"), " Scroll sideways (or drag the background) to see it all. Tap a box for details.");

// Panel contents shared by the maps.
function nodeDetails(n, loc, extra = []) {
  const out = LINKS.filter(([k]) => n[k]).map(([k, label]) => `${label} → ${n[k]}`).join(" · ");
  const warn = (n.Kind === "action" || n.Kind === "item") && !(n.Source && n.Checked) ? "Missing Source or Checked" : null;
  return [
    el("div", { class: "rhead" }, el("code", {}, n.Id), el("span", { class: "rkind" }, n.Kind), loc(n.Id)),
    el("strong", {}, n.Title),
    n.Text ? el("p", {}, n.Text) : null,
    n.Phone ? el("p", { class: "note" }, `Phone: ${n.Phone}${n.Confirm === "yes" ? " (asks first)" : ""}${n.LogCheck ? ` · ticks ${n.LogCheck}` : ""}`) : null,
    n.Checks && n.Checks.length ? el("p", { class: "note" }, `Checks: ${n.Checks.join(", ")}`) : null,
    n.Ready && n.Ready.length ? el("p", { class: "note" }, `Have ready: ${n.Ready.join("; ")}`) : null,
    n.Go ? el("p", { class: "note" }, "Goes to ", el("a", { href: n.Go }, n.Go)) : null,
    out ? el("p", { class: "note" }, out) : null,
    n.Source ? el("p", { class: "note" }, el("a", { href: n.Source, rel: "noopener" }, "Source"), n.Checked ? ` · checked ${n.Checked}` : "") : null,
    warn ? el("p", { class: "smap-warn" }, `⚠ ${warn}`) : null,
    ...extra];
}

// Download every data file in one zip (imported copies included, so an
// edited set can be passed on as it is being previewed).
async function downloadAll() {
  const files = await Promise.all(DATA_FILES.map(async ([f]) => ({ name: `data/${f}`, text: await dataText(f) })));
  const a = el("a", { href: URL.createObjectURL(makeZip(files)), download: `gigworkers-data-${localDate(new Date())}.zip` });
  document.body.append(a); a.click(); a.remove();
  setTimeout(() => URL.revokeObjectURL(a.href), 10000);
}

// Checks on an imported set: recfile schema (as CI's validate) and flow links
// and sources (as CI's check-flows). Warnings only: the import still loads.
function checkImport(texts) {
  const warn = [];
  const parsed = {};
  for (const [f, text] of Object.entries(texts)) {
    try { parsed[f] = parseRec(text); for (const e of validate(parsed[f])) warn.push(`${f}: ${e}`); }
    catch (e) { warn.push(`${f}: ${e.message}`); }
  }
  if (parsed["urgent.rec"]) {
    const steps = (parsed["urgent.rec"].types.Step?.records || []).map((r) => flatten(r, ["Checks"]));
    const checks = new Set((parsed["urgent.rec"].types.Check?.records || []).map((r) => flatten(r).Id));
    const ids = new Set(steps.map((x) => x.Id));
    for (const x of steps) {
      for (const k of ["Yes", "No", "Unsure", "Next", "Parent"]) if (x[k] && !ids.has(x[k])) warn.push(`urgent.rec ${x.Id}: ${k} points to missing ${x[k]}`);
      for (const c of [x.LogCheck, ...(x.Checks || [])].filter(Boolean)) if (!checks.has(c)) warn.push(`urgent.rec ${x.Id}: check ${c} missing`);
      if ((x.Kind === "action" || x.Kind === "item") && !(x.Source && x.Checked)) warn.push(`urgent.rec ${x.Id}: missing Source or Checked`);
    }
  }
  if (parsed["triage.rec"]) {
    const tri = (parsed["triage.rec"].types.Triage?.records || []).map((r) => flatten(r));
    const ids = new Set(tri.map((x) => x.Id));
    for (const x of tri) for (const k of ["Yes", "No", "Unsure"]) if (x[k] && !ids.has(x[k])) warn.push(`triage.rec ${x.Id}: ${k} points to missing ${x[k]}`);
  }
  if (parsed["faq.rec"]) for (const r of parsed["faq.rec"].types.Faq?.records || []) { const x = flatten(r, ["Source"]); if (!x.Source || !x.Checked) warn.push(`faq.rec ${x.Id}: missing Source or Checked`); }
  return warn;
}

async function importFiles(fileList) {
  const known = new Set(DATA_FILES.map(([f]) => f));
  const texts = {}, skipped = [];
  for (const file of fileList) {
    const entries = /\.zip$/i.test(file.name) ? await readZip(await file.arrayBuffer()) : [{ name: file.name, text: await file.text() }];
    for (const { name, text } of entries) {
      const base = name.split("/").pop();
      if (known.has(base)) texts[base] = text; else if (base) skipped.push(base);
    }
  }
  if (!Object.keys(texts).length) { toast("No data files found. Pick .rec files or a zip of them."); return; }
  try {
    for (const [f, text] of Object.entries(texts)) sessionStorage.setItem(`import:${f}`, text);
    sessionStorage.setItem("importReport", JSON.stringify({ files: Object.keys(texts), skipped, warn: checkImport(texts), at: new Date().toISOString() }));
  } catch (e) { toast("Couldn't keep the files in this tab (too big?)."); return; }
  location.reload(); // re-read everything with the imported copies
}

// The editor writes here: keep the edited text as an imported copy and
// refresh the flows the app uses, so every screen previews the edit.
function setImported(file, text) {
  try { sessionStorage.setItem(`import:${file}`, text); } catch (e) { toast("Couldn't keep the edit in this tab."); return; }
  if (file === "urgent.rec") Promise.all([load("urgent.rec", "Step", ["Checks", "Ready"]), load("urgent.rec", "Deadline"), load("urgent.rec", "Check")])
    .then(([steps, deadlines, checks]) => Object.assign(data, { steps, deadlines, checks })).catch(() => {});
  if (file === "triage.rec") load("triage.rec", "Triage").then((triage) => Object.assign(data, { triage })).catch(() => {});
  const bar = document.querySelector(".importbar");
  if (!bar) { const b = importBanner(); if (b) view.prepend(b); }
}

function editView() {
  const wide = matchMedia("(min-width: 900px)").matches;
  return [
    wide ? null : el("p", { class: "drynote" }, "The editor is made for a computer screen. It works here, but it's easier on a laptop or desktop."),
    editorView({ el, data, dataText, setImported, checkImport, downloadAll, toast, FLOWS })];
}

function stopImport() {
  try { for (const f of importedFiles()) sessionStorage.removeItem(`import:${f}`); sessionStorage.removeItem("importReport"); } catch (e) {}
  location.reload();
}

// Shown on every screen while imported data is being previewed.
function importBanner() {
  const files = importedFiles();
  if (!files.length) return null;
  const stop = el("button", { type: "button", class: "act" }, "Stop preview");
  stop.addEventListener("click", stopImport);
  return el("div", { class: "importbar", role: "status" },
    el("span", {}, el("strong", {}, "Previewing imported data"), ` (${files.join(", ")}). Only in this tab; nothing is published. `,
      el("a", { href: "#/review" }, "Review")), stop);
}

function importSection() {
  const pick = el("input", { type: "file", accept: ".rec,.zip,text/plain,application/zip", multiple: "", class: "importpick" });
  pick.addEventListener("change", () => pick.files.length && importFiles(pick.files).catch((e) => toast(`Import failed: ${e.message}`)));
  const all = el("button", { type: "button", class: "act" }, "Download all (.zip)");
  all.addEventListener("click", () => downloadAll().catch((e) => toast(`Download failed: ${e.message}`)));
  let report = null;
  try { report = JSON.parse(sessionStorage.getItem("importReport") || "null"); } catch (e) {}
  const files = importedFiles();
  return el("div", { class: "rimport" },
    el("div", { class: "acts" }, all,
      el("label", { class: "act" }, "Import edited files", pick)),
    el("p", { class: "note" }, "Import loads .rec files (or a zip of them) into this tab so you can try your changes in the app and on the maps below. ",
      "Nothing is uploaded. When it looks right, download the zip and send it to whoever maintains this site, to put in the repo."),
    files.length && report ? el("div", { class: `rreport${report.warn.length ? " warn" : ""}` },
      el("strong", {}, report.warn.length ? `${report.warn.length} thing${report.warn.length === 1 ? "" : "s"} to check` : "Imported files pass the checks"),
      report.warn.length ? el("ul", {}, ...report.warn.slice(0, 50).map((w) => el("li", {}, w))) : null,
      report.skipped.length ? el("p", { class: "note" }, `Ignored (not data files): ${report.skipped.join(", ")}`) : null,
      (() => { const b = el("button", { type: "button", class: "act" }, "Stop preview"); b.addEventListener("click", stopImport); return b; })()) : null);
}

function dataFilesSection() {
  return el("section", { class: "rfiles" },
    el("h2", {}, "Data files"),
    el("p", {}, "Everything the app shows comes from these plain text files (GNU recfiles). Download one, edit it in any ",
      "text editor, and send it back to the Hub, or edit it on GitHub if you have access."),
    importSection(),
    el("ul", { class: "list" }, ...DATA_FILES.map(([f, what]) => el("li", { class: "rfile" },
      el("div", {}, el("code", {}, f), el("span", {}, what)),
      el("div", { class: "acts" },
        imported(f) !== null
          ? el("span", { class: "sugg" }, "imported")
          : el("a", { href: `data/${f}`, download: f, class: "act" }, "Download"),
        el("a", { href: `${REPO_EDIT}data/${f}`, rel: "noopener", class: "act" }, "Edit on GitHub ↗"))))),
    el("p", { class: "note" }, "How the files work: ", el("a", { href: `${REPO_FILE}data/README.md`, rel: "noopener" }, "data/README.md"),
      ". Check edits with ", el("code", {}, "node tools/validate.mjs"), " and ", el("code", {}, "node tools/check-flows.mjs"),
      "; GitHub runs both on every change."));
}

async function lineMap(file) {
  try {
    const text = await dataText(file);
    const map = {};
    text.split("\n").forEach((line, i) => { const m = line.match(/^Id: (.+)$/); if (m) map[m[1].trim()] = i + 1; });
    return map;
  } catch (e) { return {}; }
}

function reviewView(d) {
  const box = el("div", {}, el("p", { class: "note" }, "Loading…"));
  Promise.all([lineMap("urgent.rec"), lineMap("cases.rec"), lineMap("triage.rec")]).then(([lines, caseLines, triLines]) => {
    const locIn = (file, map) => (id) => map[id]
      ? el("a", { href: `${REPO_FILE}data/${file}#L${map[id]}`, rel: "noopener", class: "loc" }, `${file}:${map[id]}`)
      : el("span", { class: "loc" }, file);
    const loc = locIn("urgent.rec", lines);

    const sections = FLOWS.map((f) => {
      const nodes = d.steps.filter((x) => x.Flow === f.id);
      const firstNow = nodes.filter((x) => x.Phase === "now").sort((a, b) => a.Order - b.Order)[0];
      const guide = firstGuideQuestion(d, f.id);
      const groups = nodes.filter((x) => x.Phase === "after" && x.Kind === "group").sort((a, b) => a.Order - b.Order);
      const dryFrom = (n) => { const b = el("button", { type: "button", class: "act" }, "Dry run from here");
        b.addEventListener("click", () => { createLog(f.id, true); location.hash = `#/urgent/${f.id}/${n.Id}`; }); return b; };
      const openScreen = (n) => el("a", { href: `#/after/${f.id}/${n.Id}`, class: "act" }, "Open screen");
      const kids = (g) => nodes.filter((x) => x.Parent === g.Id).sort((a, b) => a.Order - b.Order);
      return el("section", { class: "rflow" },
        el("h2", {}, f.label, " ", el("code", {}, f.id)),
        firstNow ? el("div", {}, el("h3", {}, "At the scene (one question per screen)"),
          storyMap({ key: `${f.id}-now`, roots: [firstNow.Id], get: nodeById, edges: linkEdges,
            details: (n) => nodeDetails(n, loc, [dryFrom(n)]) })) : null,
        guide ? el("div", {}, el("h3", {}, "After: \"Not sure where to start?\""),
          storyMap({ key: `${f.id}-guide`, roots: [guide.Id], get: nodeById, edges: linkEdges,
            details: (n) => nodeDetails(n, loc, [openScreen(n)]) })) : null,
        groups.length ? el("div", {}, el("h3", {}, "After: tick list"),
          storyMap({ key: `${f.id}-after`, roots: groups.map((g) => g.Id), get: nodeById, tree: true,
            edges: (n) => (n.Kind === "group" ? kids(n).map((x) => [x.Id, "", "e-Item"]) : []),
            details: (n) => nodeDetails(n, loc, n.Kind === "group" ? [] : [openScreen(n)]) })) : null,
        el("details", { class: "rmore" }, el("summary", {}, "Checklist items, time limits and cases"),
          el("ul", { class: "rlist" }, ...d.checks.filter((c) => c.Flow === f.id).map((c) =>
            el("li", {}, el("code", {}, c.Id), ` ${c.Text}${c.Ask === "yes" ? " (asks for detail)" : ""} `, loc(c.Id)))),
          ...d.deadlines.filter((x) => x.Flow === f.id).map((x) => el("p", { class: "note" },
            "Time limit ", el("code", {}, x.Id), `: ${x.Days} days from "${x.From}" (${x.Start || "auto"}) `, loc(x.Id))),
          ...d.cases.filter((c) => c.Flow === f.id).map((c) => el("p", { class: "note" },
            "Case ", el("code", {}, c.Id), `: ${c.Title} `, locIn("cases.rec", caseLines)(c.Id)))));
    });

    const triLoc = locIn("triage.rec", triLines);
    const triage = el("section", { class: "rflow" },
      el("h2", {}, "Home: \"Not sure?\" ", el("code", {}, "triage")),
      storyMap({ key: "triage", roots: ["start"], get: (id) => d.triage.find((x) => x.Id === id), edges: linkEdges,
        details: (n) => nodeDetails(n, triLoc, [el("a", { href: `#/unsure/${n.Id}`, class: "act" }, "Open screen")]) }));
    box.replaceChildren(mapKey(), ...sections, triage);
  });
  return [back(), el("h1", {}, "Review: flows and data"),
    el("p", { class: "lead-sm" }, "Each flow as a story map. Tap a box for its text, source and where it lives in the data."),
    el("a", { href: "#/edit", class: "btn ed-open" }, "Open the editor (drag and drop, best on a computer)"),
    (() => { const b = el("button", { type: "button", class: "linkish" }, "Download, edit or import the data files ↓");
      b.addEventListener("click", () => document.querySelector(".rfiles").scrollIntoView({ behavior: "smooth" })); return b; })(),
    box,
    dataFilesSection()];
}

// The ⋯ menu: a plain button that shows/hides the list (no <details>, which
// some phone browsers handle badly when styled as an icon button).
function setMenu(open) {
  const btn = document.getElementById("menu-btn");
  const list = document.getElementById("menu-list");
  if (!btn || !list) return;
  list.hidden = !open;
  btn.setAttribute("aria-expanded", String(open));
}
const closeMenu = () => setMenu(false);

// ---- Router ----

let data = null;

function render(d, { keepScroll = false } = {}) {
  const id = location.hash.replace(/^#\/?/, "");
  const logId = id.startsWith("log/") ? id.slice(4) : null;
  const t = TOPICS.find((x) => x.id === id);
  const [, phase, flowId, nodeId] = id.match(/^(urgent|after)\/([^/]+)(?:\/(.+))?$/) || [];
  const f = flowById(flowId);
  const node = f && nodeId && d.steps.find((x) => x.Flow === f.id && x.Id === nodeId);
  const inFlow = Boolean(f);
  const nodes = id === "about" ? about(d)
    : id === "saved" ? saved(d)
    : id === "send" ? sendView({})
    : id.startsWith("send/log/") ? sendView({ log: getLogs().find((l) => l.id === id.slice(9)) })
    : id.startsWith("send/item/") ? (() => {
        const [fid, iid, lid] = id.slice(10).split("/");
        const fl = flowById(fid);
        return sendView({ flow: fl, item: d.steps.find((x) => x.Id === iid), answers: getGuide(fid),
          log: lid ? getLogs().find((l) => l.id === lid) : undefined });
      })()
    : id.startsWith("send/topic/") ? sendView({ topic: TOPICS.find((x) => x.id === id.slice(11)) })
    : id === "log" ? logList()
    : logId ? logView(getLogs().find((l) => l.id === logId))
    : id === "urgent" ? urgentMenu()
    : id === "after" ? afterMenu()
    : id === "review" ? reviewView(d)
    : id === "faq" ? faqView(d)
    : id === "edit" ? editView()
    : id === "dryrun" ? (setDryPending(true), location.replace("#/"), [])
    : id === "unsure" || id.startsWith("unsure/") ? unsureView(d, id.slice(7))
    : id === "details" || id === "bike" ? detailsView(d)
    : phase === "urgent" && f && node ? nowScreen(d, f, node)
    : phase === "urgent" && f ? nowStart(d, f)
    : phase === "after" && f && node && node.Kind === "question" ? afterQuestion(d, f, node)
    : phase === "after" && f && node ? afterItem(d, f, node)
    : phase === "after" && f ? afterTree(d, f)
    : id === "busy" ? busy(d)
    : id === "toilets" ? toilets(d)
    : t ? topic(d, t)
    : home(d);
  if (!nodes.length) return; // screen redirected
  document.body.dataset.route = id.split("/")[0] || "home"; // lets the review page go wide on desktop
  view.replaceChildren(importBanner() || "", ...(inFlow ? [] : [resumeBanner()]).filter(Boolean), ...nodes.filter(Boolean));
  if (keepScroll) return;
  if (id) view.focus();
  window.scrollTo(0, 0);
}

async function main() {
  setupTheme();
  drawSavedCount();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  try {
    const [channels, times, links, toiletList, steps, deadlines, checks, recipients, tips, cases, triage, faqs] = await Promise.all([
      load("hub.rec", "Channel"), load("hub.rec", "BusyTime"),
      load("links.rec", "Link", ["Need"]), load("toilets.rec", "Toilet"),
      load("urgent.rec", "Step", ["Checks", "Ready"]), load("urgent.rec", "Deadline"), load("urgent.rec", "Check"),
      load("recipients.rec", "Recipient", ["Ticks", "Suggest"]),
      load("bike.rec", "Tip"),
      load("cases.rec", "Case"),
      load("triage.rec", "Triage"),
      load("faq.rec", "Faq", ["Source"]),
    ]);
    const d = { channels, times, links, toilets: toiletList, steps, deadlines, checks, recipients, tips, cases, triage, faqs };
    data = d;
    addEventListener("hashchange", () => { closeMenu(); render(d); });
    // ⋯ menu: the button toggles it; tapping a link or anywhere else closes it.
    document.addEventListener("click", (e) => {
      if (e.target.closest("#menu-btn")) setMenu(document.getElementById("menu-list").hidden);
      else if (!e.target.closest(".menu") || e.target.closest(".menu-list a")) closeMenu();
    });
    document.addEventListener("keydown", (e) => { if (e.key === "Escape") closeMenu(); });
    render(d);
  } catch (e) {
    view.replaceChildren(el("p", {}, "Couldn't load. Try ", el("a", { href: "https://gigworkers.org.au/" }, "gigworkers.org.au"), "."));
    console.error(e);
  }
}

main();
