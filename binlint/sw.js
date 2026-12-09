/**
 * Binlint service worker.
 *
 * The app must work at the bin, which is often the worst signal in the
 * building. The shell and the rulepacks are precached; the CLIP weights are
 * cached by transformers.js in the Cache API after the first scan. Network
 * first for HTML so a deploy is picked up, cache first for everything else.
 */

const VERSION = 'binlint-v2';
const SHELL = [
  './',
  './index.html',
  './styles/app.css',
  './src/main.js',
  './src/engine.js',
  './src/catalog.js',
  './src/i18n.js',
  './src/vision.js',
  './src/rulepacks/index.js',
  './src/rulepacks/seoul.json',
  './src/rulepacks/new-york-city.json',
  './src/rulepacks/san-francisco.json',
  './src/rulepacks/berlin.json',
  './src/rulepacks/generic.json',
  './manifest.webmanifest',
  './icons/icon.svg',
];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(VERSION).then((cache) => cache.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((key) => key !== VERSION).map((key) => caches.delete(key))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;

  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return; // model weights: let the library cache them

  const isDocument = request.mode === 'navigate' || request.destination === 'document';
  if (isDocument) {
    event.respondWith(
      fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => caches.match(request).then((cached) => cached || caches.match('./index.html')))
    );
    return;
  }

  event.respondWith(
    caches.match(request).then((cached) => {
      const network = fetch(request)
        .then((response) => {
          const copy = response.clone();
          caches.open(VERSION).then((cache) => cache.put(request, copy));
          return response;
        })
        .catch(() => cached);
      // Stale-while-revalidate: the app opens instantly from cache and picks up
      // a deploy on the next visit, without a manual version bump.
      return cached || network;
    })
  );
});
