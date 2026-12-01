// Landing page. One-way flow: data files -> render.
// The only state is which topic is selected; location is used once to sort
// toilets on the device and is never sent anywhere.

import { parseRec, flatten } from "./recfile.js";

const NEEDS = [
  ["rights", "Pay & rights"],
  ["union", "Union"],
  ["safety", "Safety"],
  ["tax", "Tax & ABN"],
  ["health", "Health"],
  ["living", "Living & study"],
];

const $ = (id) => document.getElementById(id);

function el(tag, attrs = {}, ...children) {
  const n = document.createElement(tag);
  for (const [k, v] of Object.entries(attrs)) n.setAttribute(k, v);
  for (const c of children) n.append(c);
  return n;
}

async function load(file, type, multi = []) {
  const res = await fetch(`data/${file}`);
  if (!res.ok) throw new Error(`${file}: HTTP ${res.status}`);
  const parsed = parseRec(await res.text());
  return (parsed.types[type]?.records || []).map((r) => flatten(r, multi));
}

function renderHub(channels) {
  const pick = ["website", "whatsapp", "contact-form"];
  const label = { website: "gigworkers.org.au", whatsapp: "Join riders' WhatsApp", "contact-form": "Contact the Hub" };
  for (const id of pick) {
    const c = channels.find((x) => x.Id === id);
    if (!c) continue;
    $("hub").append(el("a", { href: c.Url, class: id === "whatsapp" ? "primary" : "" }, label[id]));
  }
}

function renderNeeds(links) {
  const box = $("needs");
  for (const [need, label] of NEEDS) {
    const b = el("button", { type: "button", "aria-pressed": "false" }, label);
    b.addEventListener("click", () => {
      for (const x of box.children) x.setAttribute("aria-pressed", String(x === b));
      showLinks(links.filter((l) => l.Need.includes(need)));
    });
    box.append(b);
  }
}

function showLinks(list) {
  $("links").replaceChildren(...list.map((l) =>
    el("a", { href: l.Url, rel: "noopener" },
      el("strong", {}, l.Title),
      el("span", {}, [l.Provider, l.Note].filter(Boolean).join(" — ")))));
}

function renderBusy(times) {
  $("busy").replaceChildren(...times.map((t) => {
    const when = t.Start === t.End ? t.Start : `${t.Start}–${t.End}`;
    return el("li", {}, `${t.Days}, ${when}: ${t.Where}`);
  }));
}

// Distance in km (haversine).
function km(lat1, lon1, lat2, lon2) {
  const r = Math.PI / 180;
  const a = Math.sin((lat2 - lat1) * r / 2) ** 2 +
    Math.cos(lat1 * r) * Math.cos(lat2 * r) * Math.sin((lon2 - lon1) * r / 2) ** 2;
  return 12742 * Math.asin(Math.sqrt(a));
}

function showNearest(toilets, lat, lon) {
  const near = toilets
    .map((t) => ({ t, d: km(lat, lon, +t.Lat, +t.Lon) }))
    .sort((a, b) => a.d - b.d)
    .slice(0, 5);
  $("near").replaceChildren(...near.map(({ t, d }) => {
    const dir = `https://www.google.com/maps/dir/?api=1&destination=${t.Lat},${t.Lon}`;
    const meta = [d < 1 ? `${Math.round(d * 1000)} m` : `${d.toFixed(1)} km`, t.Hours,
      t.Accessible === "yes" ? "accessible" : null].filter(Boolean).join(" · ");
    return el("li", {}, el("a", { href: dir, rel: "noopener" }, t.Name),
      el("span", { class: "meta" }, meta));
  }));
}

function setupNear(toilets) {
  const btn = $("near-btn");
  btn.addEventListener("click", () => {
    if (!navigator.geolocation) { btn.textContent = "Location not available on this device"; return; }
    btn.textContent = "Finding…";
    navigator.geolocation.getCurrentPosition(
      (p) => { showNearest(toilets, p.coords.latitude, p.coords.longitude); btn.textContent = "Refresh"; },
      () => { btn.textContent = "Location blocked — allow it and tap again"; },
      { enableHighAccuracy: false, timeout: 15000, maximumAge: 60000 });
  });
}

async function main() {
  try {
    const [channels, times, links, toilets] = await Promise.all([
      load("hub.rec", "Channel"),
      load("hub.rec", "BusyTime"),
      load("links.rec", "Link", ["Need"]),
      load("toilets.rec", "Toilet"),
    ]);
    renderHub(channels);
    renderNeeds(links);
    renderBusy(times);
    setupNear(toilets);
    $("ack").textContent = "Made on Wurundjeri and Boonwurrung Country of the Eastern Kulin Nation.";
  } catch (e) {
    $("links").textContent = "Couldn't load the help list. Try gigworkers.org.au.";
    console.error(e);
  }
}

main();
