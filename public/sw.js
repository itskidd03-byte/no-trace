// Service worker for NO TRACE.
// It keeps the game shell in the browser cache, so the game opens offline and the
// browser allows "Install app" / "Add to Home screen". On Android, Chrome builds a
// real APK (a WebAPK) from the manifest and this worker when the player installs it.

const CACHE = 'no-trace-shell-v1';

self.addEventListener('install', () => {
  self.skipWaiting();
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Other hosts (cloud sync and so on) go straight to the network.
  if (url.origin !== self.location.origin) return;
  // Partial downloads (range requests) are not cached.
  if (req.headers.has('range')) return;

  if (req.mode === 'navigate') {
    // Pages: try the network first, fall back to the cached shell when offline.
    event.respondWith(
      fetch(req)
        .then((res) => {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || caches.match('./index.html') || caches.match('./')))
    );
    return;
  }

  // Files (scripts, styles, icons, models): serve from the cache, refresh it in the background.
  event.respondWith(
    caches.match(req).then((hit) => {
      const network = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE).then((c) => c.put(req, copy));
          }
          return res;
        })
        .catch(() => hit);
      return hit || network;
    })
  );
});
