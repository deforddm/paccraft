/* PacCraft service worker — caches the app so it plays offline.
 * Release checklist: bump CACHE (and VERSION in src/app.js) every time you ship.
 * A new version downloads in the background, then waits; the game shows an
 * "Update ready" button, and tapping it activates the new version and reloads. */
var CACHE = 'paccraft-v5.99.0';
// versions shipped before the update button existed can't show it, so they switch over automatically
var LEGACY = ['paccraft-v1.0.0'];
var ASSETS = [
  './', './index.html', './manifest.webmanifest',
  './src/style.css', './src/world.js', './src/game.js', './src/textures.js', './src/audio.js', './src/render.js', './src/builder.js', './src/pet.js', './src/quest.js', './src/cab.js', './src/games/breaker.js', './src/games/digger.js', './src/games/dash.js', './src/games/invaders.js', './src/games/crossing.js', './src/games/snake.js', './src/games/stack.js', './src/games/tntmaze.js', './src/games/cubehop.js', './src/games/tower.js', './src/games/caveworm.js', './src/games/skyguard.js', './src/games/meteor.js', './src/games/minecart.js', './src/games/bonk.js', './src/mini.js', './src/games/pack-action1.js', './src/games/pack-action2.js', './src/games/pack-skill.js', './src/games/pack-puzzle1.js', './src/games/pack-puzzle2.js', './src/games/pack-brain.js', './src/games/pack-v53.js', './src/games/pack-v54.js', './src/games/pack-v58.js', './src/games/pack-v511.js', './src/games/pack-v514.js', './src/games/pack-v515.js', './src/games/pack-v517.js', './src/games/pack-v519.js', './src/games/pack-v523.js', './src/games/pack-v525.js', './src/games/pack-v531.js', './src/games/pack-v532.js', './src/games/pack-v549.js', './src/games/pack-v561.js', './src/games/pack-v566.js', './src/games/pack-v574.js', './src/games/pack-v576.js', './src/games/pack-v578.js', './src/games/pack-v581.js', './src/games/pack-v586.js', './src/games/pack-v593.js', './src/games/pack-v597.js', './src/games/pack-v599.js', './src/games/bosstower.js', './src/app.js',
  './fonts/bungee-latin-400-normal.woff2', './fonts/rubik-latin-500-normal.woff2', './fonts/rubik-latin-700-normal.woff2', './fonts/rubik-latin-900-normal.woff2',
  './icons/icon-192.png', './icons/icon-512.png', './icons/maskable-512.png', './icons/apple-touch-icon.png', './icons/favicon-64.png'
];
self.addEventListener('install', function (e) {
  e.waitUntil(caches.open(CACHE).then(function (c) {
    // cache: 'reload' skips the browser's HTTP cache so a release never packs stale files
    return c.addAll(ASSETS.map(function (u) { return new Request(u, { cache: 'reload' }); }));
  }).then(function () { return caches.keys(); }).then(function (keys) {
    if (keys.some(function (k) { return LEGACY.indexOf(k) >= 0; })) return self.skipWaiting();
  }));
});
self.addEventListener('message', function (e) {
  if (e.data && e.data.type === 'SKIP_WAITING') self.skipWaiting();
});
self.addEventListener('activate', function (e) {
  e.waitUntil(caches.keys().then(function (keys) {
    return Promise.all(keys.filter(function (k) { return k !== CACHE; }).map(function (k) { return caches.delete(k); }));
  }).then(function () { return self.clients.claim(); }));
});
// Cache-only for files this version installed, so every release stays internally consistent —
// a new release arrives as a whole through the update flow, never file-by-file underneath a
// running game. Anything not in this version's cache falls back to the network.
self.addEventListener('fetch', function (e) {
  if (e.request.method !== 'GET') return;
  var url = new URL(e.request.url);
  if (url.origin !== location.origin) return;
  if (url.pathname.slice(-6) === '/sw.js') return;
  e.respondWith(caches.open(CACHE).then(function (cache) {
    return cache.match(e.request, { ignoreSearch: true }).then(function (cached) {
      if (cached) return cached;
      return fetch(e.request).then(function (res) {
        if (res && res.ok) cache.put(e.request, res.clone());
        return res;
      }).catch(function () { return new Response('Offline', { status: 503, statusText: 'Offline' }); });
    });
  }));
});
