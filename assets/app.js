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
  return [
    el("a", { href: "#/urgent", class: "urgent" }, icon("urgent"),
      el("span", {}, "Urgent help", el("small", {}, "Hurt, crashed, deactivated or underpaid"))),
    el("p", { class: "lead" }, "What do you need help with?"),
    el("nav", { class: "tiles", "aria-label": "Topics" },
      ...TOPICS.map((t) => el("a", { href: `#/${t.id}`, class: "tile" }, icon(t.id), t.label))),
    wa && el("a", { href: wa.Url, class: "wa", rel: "noopener" },
      el("span", {}, "Talk to other riders", el("small", {}, "Join the riders' WhatsApp group"))),
    el("p", { class: "foot" }, el("a", { href: "#/about" }, "About · Contact the Hub")),
  ];
}

function topic(d, t) {
  const links = d.links.filter((l) => l.Need.includes(t.id));
  return [back(), el("h1", {}, t.label),
    el("ul", { class: "list" }, ...links.map((l) => savable(`link:${l.Id}`, l.Url, l.Title, l.Provider)))];
}

const FLOWS = [
  { id: "hurt", label: "I'm hurt or in a crash" },
  { id: "deactivated", label: "I've been deactivated or underpaid" },
];

function urgentMenu() {
  return [back(), el("h1", {}, "Urgent help"),
    el("ul", { class: "list" }, ...FLOWS.map((f) => item(`#/urgent/${f.id}`, f.label))),
    el("p", { class: "note" }, "In danger right now? Call ", el("a", { href: "tel:000" }, "000"), ".")];
}

function urgentFlow(d, f) {
  const steps = d.steps.filter((s) => s.Flow === f.id).sort((a, b) => a.Order - b.Order);
  return [el("a", { href: "#/urgent", class: "back" }, "‹ Back"), el("h1", {}, f.label),
    el("ol", { class: "steps" }, ...steps.map((s) => el("li", {},
      el("strong", {}, s.Title),
      s.Text ? el("p", {}, s.Text) : null,
      el("div", { class: "acts" },
        s.Phone ? el("a", { href: `tel:${s.Phone}`, class: "act call" }, s.PhoneLabel || s.Phone) : null,
        s.Url ? el("a", { href: s.Url, class: "act", rel: "noopener" }, s.UrlLabel || "More") : null)))),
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

// ---- Router ----

function render(d) {
  const id = location.hash.replace(/^#\/?/, "");
  const t = TOPICS.find((x) => x.id === id);
  const flow = FLOWS.find((f) => id === `urgent/${f.id}`);
  const nodes = id === "about" ? about(d)
    : id === "saved" ? saved(d)
    : id === "urgent" ? urgentMenu()
    : flow ? urgentFlow(d, flow)
    : id === "busy" ? busy(d)
    : id === "toilets" ? toilets(d)
    : t ? topic(d, t)
    : home(d);
  view.replaceChildren(...nodes.filter(Boolean));
  if (id) view.focus();
  window.scrollTo(0, 0);
}

async function main() {
  setupTheme();
  drawSavedCount();
  if ("serviceWorker" in navigator) navigator.serviceWorker.register("sw.js").catch(() => {});
  try {
    const [channels, times, links, toiletList, steps] = await Promise.all([
      load("hub.rec", "Channel"), load("hub.rec", "BusyTime"),
      load("links.rec", "Link", ["Need"]), load("toilets.rec", "Toilet"),
      load("urgent.rec", "Step"),
    ]);
    const d = { channels, times, links, toilets: toiletList, steps };
    addEventListener("hashchange", () => render(d));
    render(d);
  } catch (e) {
    view.replaceChildren(el("p", {}, "Couldn't load. Try ", el("a", { href: "https://gigworkers.org.au/" }, "gigworkers.org.au"), "."));
    console.error(e);
  }
}

main();
