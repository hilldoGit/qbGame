const CACHE_NAME = 'qb-game-v4.17';
const PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=4.17',
  './js/config.js?v=4.17',
  './js/playbook.js?v=4.17',
  './js/audio.js?v=4.17',
  './js/entities.js?v=4.17',
  './js/renderer.js?v=4.17',
  './js/cheer.js?v=4.17',
  './js/fg.js?v=4.17',
  './js/fullgame.js?v=4.17',
  './js/supabase_client.js?v=4.17',
  './js/season_league.js?v=4.17',
  './js/season_engine.js?v=4.17',
  './js/online_match.js?v=4.17',
  './js/online_league.js?v=4.17',
  './js/season_ui.js?v=4.17',
  './js/tutorial.js?v=4.17',
  './js/game.js?v=4.17',
  './manifest.webmanifest?v=4.17',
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
