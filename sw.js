const CACHE_NAME = 'qb-game-v2.7';
const PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=2.7',
  './js/config.js?v=2.7',
  './js/playbook.js?v=2.7',
  './js/audio.js?v=2.7',
  './js/entities.js?v=2.7',
  './js/renderer.js?v=2.7',
  './js/cheer.js?v=2.7',
  './js/fg.js?v=2.7',
  './js/fullgame.js?v=2.7',
  './js/season_league.js?v=2.7',
  './js/season_engine.js?v=2.7',
  './js/season_ui.js?v=2.7',
  './js/game.js?v=2.7',
  './manifest.webmanifest?v=2.7',
  './icons/icon-192.png',
  './icons/icon-512.png',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.addAll(PRECACHE_URLS))
      .catch(() => {})
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys
            .filter((key) => key !== CACHE_NAME)
            .map((key) => caches.delete(key))
        )
      )
      .then(() => self.clients.claim())
  );
});

// Network-first strategy: always get latest deploys when online, fall back to cache offline
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res && res.status === 200) {
          const copy = res.clone();
          caches.open(CACHE_NAME).then((cache) => cache.put(req, copy));
        }
        return res;
      })
      .catch(() => caches.match(req).then((cached) => cached || caches.match('./index.html')))
  );
});
