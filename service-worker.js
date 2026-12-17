/* ============================================================
   Red primero, caché de respaldo.

   El orden importa: si el caché fuera primero, una versión vieja
   podría quedar pegada en el celular de un vendedor —que es lo que
   pasaba antes—. Así siempre gana lo que está publicado, y el caché
   solo entra cuando no hay señal.

   Al cambiar VERSION se limpia todo lo anterior.
   ============================================================ */
const VERSION = "lb-2026-09-13c";
const BASE = [
  "./", "./index.html", "./login.html", "./app.js", "./brand.js",
  "./manifest.json", "./icons/icon-192.png", "./icons/icon-512.png",
  "./icons/favicon.svg"
];

self.addEventListener("install", e => {
  e.waitUntil(
    caches.open(VERSION).then(c => c.addAll(BASE)).then(() => self.skipWaiting())
  );
});

self.addEventListener("activate", e => {
  e.waitUntil(
    caches.keys()
      .then(ks => Promise.all(ks.filter(k => k !== VERSION).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener("fetch", e => {
  const req = e.request;
  if (req.method !== "GET") return;

  // La API y Cloudinary nunca se cachean: son datos del momento.
  const url = new URL(req.url);
  if (url.origin !== location.origin) return;

  e.respondWith(
    fetch(req)
      .then(res => {
        const copia = res.clone();
        caches.open(VERSION).then(c => c.put(req, copia)).catch(() => {});
        return res;
      })
      .catch(() => caches.match(req).then(r => r || caches.match("./index.html")))
  );
});
