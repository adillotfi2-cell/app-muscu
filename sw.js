// Cache hors ligne : sert la version en cache tout de suite, met à jour en arrière-plan.
const CACHE = 'muscu-v1.17.1';
const FILES = [
  './', 'index.html', 'css/app.css', 'manifest.webmanifest',
  'js/app.js', 'js/store.js', 'js/logic.js', 'js/body.js', 'js/exercises.js', 'js/charts.js', 'js/trophies.js', 'js/measures.js', 'js/photos.js', 'js/daily.js', 'assets/rappel-mensurations.ics',
  'fonts/anton.woff2', 'fonts/playfair.woff2', 'fonts/playfair-italic.woff2', 'fonts/blackops.woff2', 'fonts/cormorant.woff2', 'fonts/cormorant-italic.woff2', 'fonts/sharetech.woff2', 'fonts/inter.woff2', 'assets/statue.jpg', 'assets/muscles.png', 'assets/hero.jpg',
  'icons/icon-180.png', 'icons/icon-192.png', 'icons/icon-512.png',
];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(FILES)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(keys => Promise.all(keys.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return;
  e.respondWith(caches.open(CACHE).then(async cache => {
    const cached = await cache.match(e.request, { ignoreSearch: true });
    const fresh = fetch(e.request).then(r => { if (r.ok) cache.put(e.request, r.clone()); return r; }).catch(() => cached);
    return cached || fresh;
  }));
});

self.addEventListener('notificationclick', e => {
  e.notification.close();
  e.waitUntil(self.clients.matchAll({ type: 'window' }).then(cs => cs[0] ? cs[0].focus() : self.clients.openWindow('./#/session')));
});
