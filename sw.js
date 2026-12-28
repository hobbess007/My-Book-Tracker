const PRE = 'my-book-tracker-', V = PRE + 'v5';
const FILES = ['./', 'index.html', 'app.css', 'app.js', 'store.js', 'lookup.js', 'scan.js', 'sync.js', 'firebase-config.js', 'manifest.webmanifest',
  'vendor/zxing.js', 'vendor/zxing_reader.wasm', 'vendor/firebase.js', 'vendor/literata.woff2', 'vendor/literata-ext.woff2',
  'icons/icon-192.png', 'icons/icon-512.png', 'icons/maskable-512.png'];
self.addEventListener('install', e => e.waitUntil(
  caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
// Only this app's own old files are removed: the other apps on this site share the same storage.
self.addEventListener('activate', e => e.waitUntil(
  caches.keys().then(k => Promise.all(k.filter(n => n.startsWith(PRE) && n !== V).map(n => caches.delete(n)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.registration.scope)) return;
  e.respondWith(caches.open(V).then(c => c.match(e.request, { ignoreSearch: true })).then(r => r || fetch(e.request)));
});
