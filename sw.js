const CACHE_NAME = 'qb-game-v4.31';
const PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=4.31',
  './js/config.js?v=4.31',
  './js/playbook.js?v=4.31',
  './js/audio.js?v=4.31',
  './js/entities.js?v=4.31',
  './js/renderer.js?v=4.31',
  './js/cheer.js?v=4.31',
  './js/fg.js?v=4.31',
  './js/fullgame.js?v=4.31',
  './js/supabase_client.js?v=4.31',
  './js/season_league.js?v=4.31',
  './js/season_engine.js?v=4.31',
  './js/online_match.js?v=4.31',
  './js/online_league.js?v=4.31',
  './js/season_ui.js?v=4.31',
  './js/tutorial.js?v=4.31',
  './js/game.js?v=4.31',
  './manifest.webmanifest?v=4.31',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './audio/hike.wav',
  './audio/down_1_home.wav',
  './audio/down_2_home.wav',
  './audio/down_3_home.wav',
  './audio/down_4_home.wav',
  './audio/two_pt_home.wav',
  './audio/touchdown_home.wav',
  './audio/fg_good_home.wav',
  './audio/fg_miss_home.wav',
  './audio/down_1_neutral.wav',
  './audio/down_2_neutral.wav',
  './audio/down_3_neutral.wav',
  './audio/down_4_neutral.wav',
  './audio/two_pt_neutral.wav',
  './audio/touchdown_neutral.wav',
  './audio/fg_good_neutral.wav',
  './audio/fg_miss_neutral.wav',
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
