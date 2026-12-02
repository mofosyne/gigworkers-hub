// Offline support. Pre-cache the whole site on install. When online, always
// fetch fresh files (so fixes reach riders straight away) and update the
// cache; when offline, serve the cached copy.
// Bump VERSION when the file list changes.
const VERSION = "v49";
const FILES = [
  "./", "index.html", "manifest.webmanifest",
  "assets/app.js", "assets/recfile.js", "assets/zip.js", "assets/editor.js", "assets/style.css",
  "assets/logo.png", "assets/icon.png", "assets/icon-192.png", "assets/icon-512.png", "assets/apple-touch-icon.png",
  "data/hub.rec", "data/links.rec", "data/urgent.rec", "data/recipients.rec", "data/bike.rec", "data/cases.rec", "data/triage.rec", "data/faq.rec", "data/toilets.rec", "data/map.rec", "data/facilities.rec",
];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys()
    .then((keys) => Promise.all(keys.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
    .then(() => self.clients.claim()));
});

// Network first, cache as fallback.
self.addEventListener("fetch", (e) => {
  const url = new URL(e.request.url);
  if (e.request.method !== "GET" || url.origin !== location.origin) return;
  e.respondWith(caches.open(VERSION).then(async (c) => {
    try {
      const r = await fetch(e.request, { cache: "no-cache" });
      if (r.ok) c.put(e.request, r.clone());
      return r;
    } catch (err) {
      const cached = await c.match(e.request, { ignoreSearch: true });
      if (cached) return cached;
      throw err;
    }
  }));
});
