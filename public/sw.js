// Daily Pulse service worker — makes the app open with no internet.
const VERSION = 'dp-v2';
const SHELL = ['./', 'index.html', 'styles.css', 'app.js', 'learn.json', 'manifest.webmanifest', 'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png'];
const IMG_CACHE = 'dp-img';
const IMG_MAX = 400;

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION && k !== IMG_CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

async function trimImages() {
  const c = await caches.open(IMG_CACHE);
  const keys = await c.keys();
  for (let i = 0; i < keys.length - IMG_MAX; i++) await c.delete(keys[i]);
}

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);

  // feed.json: always network (the app stores items in IndexedDB itself)
  if (url.pathname.endsWith('/feed.json')) return;

  // app shell + fonts: cache first, update in background
  if (url.origin === location.origin || url.host.includes('fonts.g')) {
    e.respondWith(
      caches.open(VERSION).then(async (c) => {
        const hit = await c.match(req, { ignoreSearch: url.origin === location.origin });
        const net = fetch(req).then((r) => { if (r.ok || r.type === 'opaque') c.put(req, r.clone()); return r; }).catch(() => hit);
        return hit || net;
      })
    );
    return;
  }

  // story images: cache so cards still have pictures offline
  if (req.destination === 'image') {
    e.respondWith(
      caches.open(IMG_CACHE).then(async (c) => {
        const hit = await c.match(req);
        if (hit) return hit;
        try {
          const r = await fetch(req);
          c.put(req, r.clone()).then(trimImages);
          return r;
        } catch { return new Response('', { status: 504 }); }
      })
    );
  }
});
