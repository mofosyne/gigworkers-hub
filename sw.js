// Offline support. Pre-cache the whole site on install; afterwards serve from
// cache straight away and refresh the cache in the background when online.
// Bump VERSION when the file list changes.
const VERSION = "v17";
const FILES = [
  "./", "index.html", "manifest.webmanifest",
  "assets/app.js", "assets/recfile.js", "assets/style.css",
  "assets/logo.png", "assets/icon.png", "assets/icon-192.png", "assets/icon-512.png", "assets/apple-touch-icon.png",
  "data/hub.rec", "data/links.rec", "data/urgent.rec", "data/recipients.rec", "data/bike.rec", "data/cases.rec", "data/toilets.rec",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    const cached = await c.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then((r) => { if (r.ok) c.put(e.request, r.clone()); return r; });
    if (cached) { e.waitUntil(fresh.catch(() => {})); return cached; }
    return fresh;
  }));
});
