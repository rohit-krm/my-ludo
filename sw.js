const CACHE_NAME = 'zap-ludo-v3';
const ASSETS = [
    './',
    './index.html',
    './styles.css?v=3',
    './sound.js?v=3',
    './ludo-engine.js?v=3',
    './webrtc.js?v=3',
    './app.js?v=3',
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
