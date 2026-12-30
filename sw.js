const APP_VERSION = '4.54';
const CACHE_NAME = `qb-game-v${APP_VERSION}`;
const PRECACHE_URLS = [
  './',
  './index.html',
  './styles.css?v=4.54',
  './js/config.js?v=4.54',
  './js/analytics.js?v=4.54',
  './js/playbook.js?v=4.54',
  './js/audio.js?v=4.54',
  './js/entities.js?v=4.54',
  './js/renderer.js?v=4.54',
  './js/cheer.js?v=4.54',
  './js/fg.js?v=4.54',
  './js/fullgame.js?v=4.54',
  './js/supabase_client.js?v=4.54',
  './js/season_league.js?v=4.54',
  './js/season_engine.js?v=4.54',
  './js/online_match.js?v=4.54',
  './js/online_league.js?v=4.54',
  './js/season_ui.js?v=4.54',
  './js/tutorial.js?v=4.54',
  './js/feedback.js?v=4.54',
  './js/game.js?v=4.54',
  './manifest.webmanifest?v=4.54',
  './favicon.ico?v=4.54',
  './icons/favicon.svg?v=4.54',
  './icons/favicon-16.png?v=4.54',
  './icons/favicon-32.png?v=4.54',
  './icons/favicon-48.png?v=4.54',
  './icons/apple-touch-icon.png?v=4.54',
  './icons/icon-192.png',
  './icons/icon-512.png',
  './audio/hike.wav',
  './audio/audible.wav',
  './audio/down_1_home.wav',
  './audio/down_2_home.wav',
  './audio/down_3_home.wav',
  './audio/down_4_home.wav',
  './audio/first_and_goal_home.wav',
  './audio/two_pt_home.wav',
  './audio/touchdown_home.wav',
  './audio/fg_good_home.wav',
  './audio/fg_miss_home.wav',
  './audio/down_1_neutral.wav',
  './audio/down_2_neutral.wav',
  './audio/down_3_neutral.wav',
  './audio/down_4_neutral.wav',
  './audio/first_and_goal_neutral.wav',
  './audio/two_pt_neutral.wav',
  './audio/touchdown_neutral.wav',
  './audio/fg_good_neutral.wav',
  './audio/fg_miss_neutral.wav',
  './audio/interception.wav',
  './audio/fumble.wav',
  './audio/sack.wav',
  './audio/turnover_downs.wav',
  './audio/two_min_warning.wav',
  './audio/timeout.wav',
  './audio/overtime.wav',
  './audio/fg_doink.wav',
  './audio/touchback.wav',
  './audio/two_pt_good.wav',
  './audio/two_pt_fail.wav',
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

self.addEventListener('message', (event) => {
  if (event.data && event.data.type === 'GET_VERSION' && event.ports && event.ports[0]) {
    event.ports[0].postMessage({ version: APP_VERSION });
  }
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
