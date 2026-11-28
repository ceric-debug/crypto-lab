const CACHE = 'cryptolab-shell-__BUILD_REVISION__';
const SHELL = [
  './', './index.html', './config.js', './manifest.webmanifest', './pwa.js',
  './app-icon.svg', './assets/icon-192.png', './assets/icon-512.png',
  './assets/icon-maskable.png', './assets/apple-touch-icon.png',
  './app.js', './styles.css', './analytics.js'
];
const root = new URL(self.registration.scope);
const paths = new Set(SHELL.map(path => new URL(path, root).href));

self.addEventListener('install', event => {
  event.waitUntil(caches.open(CACHE).then(cache => cache.addAll(SHELL)));
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    const cachesByName = await caches.keys();
    await Promise.all(cachesByName.filter(name => name.startsWith('cryptolab-shell-') && name !== CACHE)
      .map(name => caches.delete(name)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  if (request.mode === 'navigate' && new URL(request.url).href.startsWith(root.href)) {
    event.respondWith(fetch(request).catch(async () => (await caches.open(CACHE)).match(new URL('./index.html', root))));
    return;
  }
  if (paths.has(request.url) || request.url.startsWith(new URL('./assets/', root).href)) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(request);
      if (cached) return cached;
      const response = await fetch(request);
      if (response.ok) await cache.put(request, response.clone());
      return response;
    })());
  }
});
