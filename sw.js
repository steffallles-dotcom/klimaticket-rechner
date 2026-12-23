'use strict';
// Netz zuerst, damit Updates ankommen; ohne Empfang aus dem Zwischenspeicher.
// Bei jedem Update die Version hier (CACHE, FILES) und in index.html (?v=) erhöhen, damit alte und neue Dateien nie gemischt werden.
const CACHE = 'klimaticket-rechner-v2';
const FILES = ['./', 'index.html', 'style.css?v=2', 'calc.js?v=2', 'app.js?v=2', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES.map((f) => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith('klimaticket-rechner-') && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(e.request, { ignoreSearch: e.request.mode === 'navigate' });
    const net = fetch(e.request, { cache: 'no-cache' }).then((r) => { if (r.ok) e.waitUntil(cache.put(e.request, r.clone())); return r; });
    if (!cached) return net;
    // Bei schlechtem Empfang nach 2,5 s den gespeicherten Stand zeigen
    return Promise.race([net.catch(() => cached), new Promise((ok) => setTimeout(() => ok(cached), 2500))]);
  })());
});
