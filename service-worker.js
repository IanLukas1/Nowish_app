// Nowish service worker: l'app funziona offline.
// A ogni rilascio aumentare CACHE, così i telefoni scaricano la nuova versione.
const CACHE = 'nowish-v3';
const PAGE = './';
const ASSETS = [
  PAGE,
  'manifest.json',
  'icons/icon.svg',
  'icons/icon-192.png',
  'icons/icon-512.png',
  'icons/icon-maskable-512.png',
  'icons/apple-touch-icon.png'
];

// Le risposte passate da un redirect non si possono servire alla navigazione: le ricostruiamo
async function clean(res) {
  if (!res || !res.redirected) return res;
  const body = await res.blob();
  return new Response(body, { status: res.status, statusText: res.statusText, headers: res.headers });
}

// Salva i file uno per uno: se ne manca uno, gli altri restano comunque in cache
self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    await Promise.allSettled(ASSETS.map(async (url) => {
      const res = await clean(await fetch(url, { cache: 'reload' }));
      if (res.ok) await cache.put(url, res);
    }));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

// Risponde subito dalla cache e intanto aggiorna la copia in background
self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET' || new URL(req.url).origin !== self.location.origin) return;
  const isPage = req.mode === 'navigate';

  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const key = isPage ? PAGE : req;
    const cached = await cache.match(key, { ignoreSearch: true });

    const network = fetch(req)
      .then(clean)
      .then((res) => {
        if (res && res.ok) cache.put(key, res.clone());
        return res;
      })
      .catch(() => null);

    if (cached) {
      event.waitUntil(network);
      return cached;
    }
    const res = await network;
    if (res) return res;
    return new Response('Offline', { status: 503, headers: { 'Content-Type': 'text/plain' } });
  })());
});
