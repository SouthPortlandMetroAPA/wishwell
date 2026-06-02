/* ════════════════════════════════════════════════════════════════════════
   WishWell — service worker.

   Strategy mirrors ShotClock 0.7+ exactly:
     • install: pre-cache shell + skipWaiting
     • activate: clients.claim + purge old caches
     • fetch:
         - HTML/navigation → network-first
         - everything else → cache-first w/ background revalidate
   VERSION bumped on every deploy so the byte change forces the browser
   to detect a new SW and trigger a silent update.
   ════════════════════════════════════════════════════════════════════════ */
const VERSION = '0.11';
const CACHE_NAME = 'wishwell-' + VERSION;
const SHELL = [
  './',
  './index.html',
  './version.js',
  './manifest.json',
  './icon.svg',
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(CACHE_NAME)
      .then(c => c.addAll(SHELL))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    Promise.all([
      caches.keys().then(keys =>
        Promise.all(keys.filter(k => k !== CACHE_NAME).map(k => caches.delete(k)))
      ),
      self.clients.claim()
    ])
  );
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  if (url.origin !== self.location.origin) return;

  /* HTML / navigation → network-first */
  if (e.request.mode === 'navigate' ||
      e.request.destination === 'document' ||
      url.pathname.endsWith('.html') ||
      url.pathname.endsWith('/')) {
    e.respondWith(
      fetch(e.request)
        .then(resp => {
          if (resp.ok) {
            const clone = resp.clone();
            caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
          }
          return resp;
        })
        .catch(() => caches.match(e.request).then(r => r || caches.match('./')))
    );
    return;
  }

  /* Other assets → cache-first with background revalidate */
  e.respondWith(
    caches.match(e.request).then(cached => {
      const fetchPromise = fetch(e.request).then(resp => {
        if (resp.ok) {
          const clone = resp.clone();
          caches.open(CACHE_NAME).then(c => c.put(e.request, clone));
        }
        return resp;
      }).catch(() => cached);
      return cached || fetchPromise;
    })
  );
});
