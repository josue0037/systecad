// Service worker de la beta: guarda la app para abrirla sin internet (en
// torres sin señal). Los datos (nodos compartidos, reportes pendientes) no
// pasan por aquí: los guarda la app en IndexedDB (src/beta/sinConexion.ts).
//
// - La página (/) va primero a la red: así el servidor sigue decidiendo si la
//   sesión vale. Solo si no hay red (o tarda demasiado) se sirve la copia.
// - Los archivos con hash (/_expo/static) y el catálogo salen de la copia.
// - Las fotos del lienzo (/api/topologia/foto?id=) no cambian: se guardan al verlas.
// - Nada más de /api se toca.
//
// version-json.mjs reemplaza __VERSION__ al publicar: cada publicación instala
// su propia copia y borra la anterior.
const VERSION = "__VERSION__";
const APP = `systecad-app-${VERSION}`;
const FOTOS = "systecad-fotos";
const ESPERA_RED_MS = 4000;

self.addEventListener("install", evento => {
  evento.waitUntil((async () => {
    const cache = await caches.open(APP);
    let lista = [];
    try {
      const r = await fetch("/sw-archivos.json", { cache: "no-store" });
      if (r.ok) lista = await r.json();
    } catch { /* sin lista: se guarda lo que se vaya pidiendo */ }
    // de uno en uno: un archivo que falle no tira la instalación
    for (const ruta of ["/", ...lista]) {
      try {
        const r = await fetch(ruta, { cache: "no-store", credentials: "same-origin" });
        if (sirve(r, ruta)) await cache.put(ruta, r);
      } catch { /* se intentará al pedirlo */ }
    }
    await self.skipWaiting();
  })());
});

self.addEventListener("activate", evento => {
  evento.waitUntil((async () => {
    for (const nombre of await caches.keys()) {
      if (nombre.startsWith("systecad-app-") && nombre !== APP) await caches.delete(nombre);
    }
    await self.clients.claim();
  })());
});

/** Una respuesta que vale guardar: 200 del mismo sitio, sin redirección (una sesión vencida manda a /entrar). */
function sirve(r, ruta) {
  if (!r || !r.ok || r.status !== 200 || r.type !== "basic" || r.redirected) return false;
  return new URL(r.url).pathname === new URL(ruta, self.location.origin).pathname;
}

const esPagina = url => url.pathname === "/" || url.pathname === "/index.html";

self.addEventListener("fetch", evento => {
  const req = evento.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;

  if (req.mode === "navigate") {
    if (!esPagina(url)) return;
    evento.respondWith(paginaPrimeroRed(req));
    return;
  }
  if (url.pathname === "/api/topologia/foto" && url.searchParams.get("id")) {
    evento.respondWith(primeroCopia(req, FOTOS));
    return;
  }
  if (url.pathname.startsWith("/api/") || url.pathname === "/version.json" || url.pathname === "/sw-archivos.json") return;
  evento.respondWith(primeroCopia(req, APP));
});

async function paginaPrimeroRed(req) {
  const cache = await caches.open(APP);
  const red = fetch(req).then(async r => {
    if (sirve(r, "/")) await cache.put("/", r.clone());
    return r;
  });
  // en la torre la señal puede ir y venir: si la red tarda, se usa la copia
  const tiempo = new Promise(resolver => setTimeout(resolver, ESPERA_RED_MS, null));
  try {
    const r = await Promise.race([red, tiempo]);
    if (r) return r;
  } catch { /* sin red */ }
  const copia = await cache.match("/");
  if (copia) return copia;
  return red;
}

async function primeroCopia(req, nombre) {
  const cache = await caches.open(nombre);
  const copia = await cache.match(req, { ignoreVary: true });
  if (copia) return copia;
  const r = await fetch(req);
  if (r.ok && r.status === 200 && r.type === "basic" && !r.redirected) await cache.put(req, r.clone());
  return r;
}
