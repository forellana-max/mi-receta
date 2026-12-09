// Service worker: deja la app disponible sin conexión (incluido el OCR) y muestra notificaciones.
const VERSION = 'v4';
const CORE = ['./', 'index.html', 'styles.css', 'app.js', 'manifest.webmanifest', 'icon-192.png', 'icon-512.png', 'apple-touch-icon.png',
  'ocr/tesseract.min.js', 'ocr/worker.min.js', 'ocr/lang/spa.traineddata.gz'];
const OCR_CORES = ['ocr/tesseract-core-lstm.wasm.js', 'ocr/tesseract-core-simd-lstm.wasm.js', 'ocr/tesseract-core-relaxedsimd-lstm.wasm.js'];

self.addEventListener('install', (e) => {
  e.waitUntil((async () => {
    const c = await caches.open(VERSION);
    await c.addAll(CORE);
    // Los motores de OCR pesan ~4 MB cada uno: si alguno falla, la app igual se instala.
    await Promise.all(OCR_CORES.map((u) => c.add(u).catch(() => {})));
    self.skipWaiting();
  })());
});

self.addEventListener('activate', (e) => {
  e.waitUntil((async () => {
    for (const k of await caches.keys()) if (k !== VERSION) await caches.delete(k);
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET') return;
  const url = new URL(e.request.url);
  const heavy = url.pathname.includes('/ocr/'); // pesado y casi nunca cambia: primero caché
  e.respondWith((async () => {
    if (heavy) {
      const hit = await caches.match(e.request, { ignoreSearch: true });
      if (hit) return hit;
    }
    try {
      // La app (HTML, JS, CSS) va primero a la red para que las actualizaciones lleguen solas.
      const r = await fetch(e.request, heavy ? undefined : { cache: 'no-cache' });
      if (r.ok && url.origin === location.origin) (await caches.open(VERSION)).put(e.request, r.clone());
      return r;
    } catch (err) {
      const hit = await caches.match(e.request, { ignoreSearch: true });
      return hit || (await caches.match('index.html')) || Response.error();
    }
  })());
});

self.addEventListener('notificationclick', (e) => {
  e.notification.close();
  e.waitUntil((async () => {
    const all = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    if (all.length) return all[0].focus();
    return self.clients.openWindow('./');
  })());
});
