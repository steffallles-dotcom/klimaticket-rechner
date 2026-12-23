'use strict';
// Netz zuerst, damit Updates ankommen; ohne Empfang aus dem Zwischenspeicher.
const CACHE = 'klimaticket-rechner-v1';
const FILES = ['./', 'index.html', 'style.css', 'calc.js', 'app.js', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
self.addEventListener('install', (e) => e.waitUntil(caches.open(CACHE).then((c) => c.addAll(FILES)).then(() => self.skipWaiting())));
self.addEventListener('activate', (e) => e.waitUntil(caches.keys()
  .then((keys) => Promise.all(keys.filter((k) => k.startsWith('klimaticket-rechner-') && k !== CACHE).map((k) => caches.delete(k))))
  .then(() => self.clients.claim())));
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const net = fetch(e.request).then((r) => { if (r.ok) e.waitUntil(cache.put(e.request, r.clone())); return r; });
    if (!cached) return net;
    // Bei schlechtem Empfang nach 2,5 s den gespeicherten Stand zeigen
    return Promise.race([net.catch(() => cached), new Promise((ok) => setTimeout(() => ok(cached), 2500))]);
  })());
});
