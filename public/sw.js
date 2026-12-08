// Service worker: la pantalla abre aunque no haya internet, con lo último que descargó.
// No recarga la página nunca: solo guarda copias para cuando falte la conexión.
const CACHE = "guardias-v1";
const BASICOS = ["/", "/index.html", "/base.js", "/qrcode.js", "/turnos.json", "/avisos.json", "/manifest.webmanifest", "/icono-192.png"];

self.addEventListener("install", (e) => {
  e.waitUntil(caches.open(CACHE).then((c) => Promise.allSettled(BASICOS.map((u) => c.add(u)))).then(() => self.skipWaiting()));
});
self.addEventListener("activate", (e) => {
  e.waitUntil(caches.keys().then((ks) => Promise.all(ks.filter((k) => k !== CACHE).map((k) => caches.delete(k)))).then(() => self.clients.claim()));
});

self.addEventListener("fetch", (e) => {
  const req = e.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  // El panel de administración siempre en directo
  if (url.origin === location.origin && url.pathname.startsWith("/admin")) return;
  if (url.pathname === "/api/estado") return;
  // Fuentes de Google: primero la copia guardada
  if (url.hostname === "fonts.googleapis.com" || url.hostname === "fonts.gstatic.com") {
    e.respondWith(caches.open(CACHE).then(async (c) => (await c.match(req)) || fetch(req).then((r) => { if (r.ok || r.type === "opaque") { const copia = r.clone(); c.put(req, copia); } return r; })));
    return;
  }
  if (url.origin !== location.origin) return;
  // Todo lo demás (página, datos, configuración, tiempo): primero internet; si falla, la copia guardada
  const clave = url.pathname === "/" ? "/index.html" : url.pathname;
  e.respondWith(
    fetch(req).then((r) => {
      if (r.ok) { const copia = r.clone(); e.waitUntil(caches.open(CACHE).then((c) => c.put(clave, copia))); }
      return r;
    }).catch(async () => (await caches.match(clave)) || (req.mode === "navigate" ? caches.match("/index.html") : Response.error()))
  );
});
