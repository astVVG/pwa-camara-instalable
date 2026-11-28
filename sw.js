/**
 * Service Worker con estrategia Cache First: guarda los archivos
 * de la app para que cargue rápido y funcione sin conexión.
 */

/** Nombre de la caché. Al publicar cambios hay que subir la versión para que los usuarios los reciban. */
const NOMBRE_CACHE = 'pwa-camara-v2';

/** Archivos que se guardan al instalar el Service Worker. */
const ARCHIVOS_PRECACHE = [
  './index.html',
  './styles.css',
  './app.js',
  './manifest.json',
  './icons/icon-192.png',
  './icons/icon-512.png'
];

/**
 * Instalación: guarda los archivos de la app y activa este
 * Service Worker sin esperar a que se cierren las pestañas abiertas.
 */
self.addEventListener('install', (event) => {
  event.waitUntil(
    caches.open(NOMBRE_CACHE)
      .then((cache) => cache.addAll(ARCHIVOS_PRECACHE))
      .then(() => self.skipWaiting())
  );
});

/**
 * Activación: borra las cachés de versiones anteriores y empieza
 * a controlar las páginas que ya estaban abiertas.
 */
self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches.keys()
      .then((nombres) => Promise.all(
        nombres
          .filter((nombre) => nombre !== NOMBRE_CACHE)
          .map((nombre) => caches.delete(nombre))
      ))
      .then(() => self.clients.claim())
  );
});

/**
 * Responde cada petición primero desde la caché (Cache First):
 * 1. Si el archivo está guardado, lo devuelve.
 * 2. Si no, lo descarga y guarda una copia si es válida y de este sitio.
 * 3. Sin conexión ni copia guardada, al abrir una página devuelve index.html.
 */
self.addEventListener('fetch', (event) => {
  if (event.request.method !== 'GET') {
    return;
  }

  event.respondWith(
    caches.match(event.request).then((respuestaCacheada) => {
      if (respuestaCacheada) {
        return respuestaCacheada;
      }

      return fetch(event.request)
        .then((respuestaRed) => {
          if (respuestaRed && respuestaRed.status === 200 && respuestaRed.type === 'basic') {
            const copia = respuestaRed.clone();
            caches.open(NOMBRE_CACHE).then((cache) => cache.put(event.request, copia));
          }
          return respuestaRed;
        })
        .catch(() => {
          if (event.request.mode === 'navigate') {
            return caches.match('./index.html');
          }
        });
    })
  );
});
