// Guarda la app en cache para que abra sin conexion. Al cambiar cualquier archivo,
// sube VERSION: asi se renueva todo junto y nunca se mezclan modulos de dos versiones.
const VERSION = 'v2';
const FILES = ['./', 'index.html', 'app.html', 'styles.css', 'landing.css', 'manifest.webmanifest',
  ...['app', 'store', 'ui', 'off', 'scanner', 'food', 'foods-data', 'gym', 'exercises-data', 'charts', 'progress', 'landing'].map(f => `js/${f}.js`),
  'vendor/archivo.woff2', 'vendor/zxing-reader.js', 'vendor/zxing_reader.wasm', 'icons/icon-192.png', 'icons/icon-512.png', 'icons/icon-180.png',
  'icons/logo.svg', 'img/comida.webp', 'img/gym.webp', 'img/progreso.webp'];
self.addEventListener('install', e => e.waitUntil(caches.open(VERSION).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())));
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k)))).then(() => self.clients.claim())));
self.addEventListener('fetch', e => {
  if (e.request.method !== 'GET' || new URL(e.request.url).origin !== location.origin) return; // Open Food Facts va directo a la red
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request)));
});
