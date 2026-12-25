/* Retrace service worker: caches the app shell so the tool works offline. Bump CACHE when files change. */
const CACHE = 'retrace-v11';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'assets/css/style.css?v=11', 'assets/js/main.js?v=11',
  'assets/js/util.js?v=11', 'assets/js/engine.js?v=11', 'assets/js/features.js?v=11', 'assets/js/ai.js?v=11', 'assets/js/demo.js?v=11', 'assets/js/fx.js?v=11', 'assets/js/ui.js?v=11', 'assets/js/tools.js?v=11', 'assets/js/tour.js?v=11',
  'assets/img/icon.svg', 'assets/img/icon-192.png', 'assets/img/icon-512.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => { e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== CACHE).map(k => caches.delete(k)))).then(() => self.clients.claim())); });
self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  // network first for our own files (so updates show up), cache as fallback; cache first for fonts
  const own = new URL(req.url).origin === location.origin;
  if (own) e.respondWith(fetch(req).then(r => { const c = r.clone(); caches.open(CACHE).then(k => k.put(req, c)); return r; }).catch(() => caches.match(req, { ignoreSearch: false }).then(r => r || caches.match('index.html'))));
  else if (/fonts\.(googleapis|gstatic)\.com/.test(req.url)) e.respondWith(caches.match(req).then(r => r || fetch(req).then(res => { const c = res.clone(); caches.open(CACHE).then(k => k.put(req, c)); return res; })));
});
