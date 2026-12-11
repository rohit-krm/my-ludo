const CACHE_NAME = 'zap-ludo-v1';
const ASSETS = [
    './',
    './index.html',
    './styles.css?v=1',
    './sound.js?v=1',
    './ludo-engine.js?v=1',
    './webrtc.js?v=1',
    './app.js?v=1',
    './manifest.json'
];

self.addEventListener('install', (e) => {
    e.waitUntil(caches.open(CACHE_NAME).then((cache) => cache.addAll(ASSETS)));
    self.skipWaiting();
});

self.addEventListener('activate', (e) => {
    e.waitUntil(
        caches.keys().then((keys) =>
            Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)))
        )
    );
    self.clients.claim();
});

self.addEventListener('fetch', (e) => {
    e.respondWith(
        fetch(e.request).catch(() => caches.match(e.request))
    );
});
