// Service worker: guarda los archivos de la app en el equipo para que abra sin internet.
// Al cambiar cualquier archivo de la app, sube el número de VERSION para que se actualice.
const VERSION = 'taller-v6';
const ARCHIVOS = [
  './', './index.html', './manifest.webmanifest', './css/estilos.css',
  './icons/icon-192.png', './icons/icon-512.png',
  './js/app.js', './js/db.js', './js/ui.js', './js/logica.js', './js/sesion.js', './js/constantes.js', './js/iconos.js', './js/menu.js',
  './js/modulos/inicio.js', './js/modulos/ordenes.js', './js/modulos/clientes.js', './js/modulos/equipos.js',
  './js/modulos/inventario.js', './js/modulos/prestamos.js', './js/modulos/compras.js',
  './js/modulos/caja.js', './js/modulos/reportes.js', './js/modulos/usuarios.js', './js/modulos/configuracion.js'
];

self.addEventListener('install', (e) => {
  e.waitUntil(caches.open(VERSION).then((c) => c.addAll(ARCHIVOS)).then(() => self.skipWaiting()));
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== VERSION).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

// Primero intenta la red (para recibir actualizaciones); si no hay internet, usa la copia guardada.
self.addEventListener('fetch', (e) => {
  if (e.request.method !== 'GET' || !e.request.url.startsWith(self.location.origin)) return;
  e.respondWith(
    // cache: 'no-cache' obliga a preguntar al servidor si hay versión nueva (si no la hay, responde rápido sin descargar)
    fetch(e.request, { cache: 'no-cache' })
      .then((r) => {
        const copia = r.clone();
        caches.open(VERSION).then((c) => c.put(e.request, copia));
        return r;
      })
      .catch(() => caches.match(e.request, { ignoreSearch: true }).then((r) => r || caches.match('./index.html')))
  );
});
