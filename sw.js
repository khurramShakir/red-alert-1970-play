// Code Red: 1970 — Auto-Updating Offline-Capable Service Worker
// Every `npm run build` stamps a fresh BUILD_VERSION so installed apps on
// iPad, Android, Windows PC & Chromebook automatically receive GitHub updates!
const BUILD_VERSION = '20261226071418';
const CACHE_NAME = `ra1970-pwa-${BUILD_VERSION}`;

const CORE_SHELL = ['./', './index.html', './manifest.webmanifest', './icons/icon-192.png', './icons/icon-512.png'];

self.addEventListener('install', (event) => {
  // Activate immediately so new GitHub releases take effect on the very next open
  self.skipWaiting();
  event.waitUntil(
    caches.open(CACHE_NAME).then((cache) => cache.addAll(CORE_SHELL).catch(() => {}))
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((k) => k.startsWith('ra1970-pwa-') && k !== CACHE_NAME)
            .map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  // Only handle same-origin requests (keeps external links/APIs untouched)
  if (url.origin !== self.location.origin) return;

  const isNavigation = req.mode === 'navigate' || url.pathname.endsWith('/') || url.pathname.endsWith('.html');
  const isCodeBundle = url.pathname.endsWith('.js') || url.pathname.endsWith('.css') || url.pathname.endsWith('.webmanifest');

  if (isNavigation || isCodeBundle) {
    // NETWORK-FIRST: Online users ALWAYS receive the newest GitHub Pages build immediately;
    // falls back cleanly to cached app shell when offline (e.g. airplane mode / no Wi-Fi).
    event.respondWith(
      fetch(req, { cache: 'no-cache' })
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => caches.match(req).then((hit) => hit || (isNavigation ? caches.match('./index.html') : undefined)))
    );
    return;
  }

  // STALE-WHILE-REVALIDATE for images, sprites, maps & audio:
  // Loads instantaneously from local cache AND silently updates in background when GitHub assets change!
  event.respondWith(
    caches.match(req).then((cached) => {
      const networkFetch = fetch(req)
        .then((res) => {
          if (res && res.ok) {
            const copy = res.clone();
            caches.open(CACHE_NAME).then((cache) => cache.put(req, copy)).catch(() => {});
          }
          return res;
        })
        .catch(() => cached);
      return cached || networkFetch;
    })
  );
});
