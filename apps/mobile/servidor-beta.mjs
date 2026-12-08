// Sirve la beta en un servidor propio (Ubuntu + Tailscale o Cloudflare Tunnel)
// igual que Cloudflare Pages: los archivos de dist/, las cabeceras de
// public/_headers y las funciones de functions/ (middleware de sesión y /api/*).
//
// Uso:   node servidor-beta.mjs        (lee las variables del entorno)
// Guía:  docs/beta/servidor-local.md
//
// Necesita Node 22.18 o más nuevo: carga los .ts de functions/ sin compilar.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { Readable } from 'node:stream';
import { fileURLToPath, pathToFileURL } from 'node:url';

const aqui = path.dirname(fileURLToPath(import.meta.url));
const RAIZ = path.resolve(process.env.SYSTECAD_DIST || path.join(aqui, 'dist'));
const FUNCIONES = path.join(aqui, 'functions');
const PUERTO = Number(process.env.PORT) || 8788;
const HOST = process.env.HOST || '127.0.0.1';
/** Dirección con la que entran los técnicos, p. ej. https://servidor.tailnet.ts.net. */
const ORIGEN = process.env.ORIGEN_PUBLICO?.trim().replace(/\/+$/, '') || '';

// Las mismas variables que Cloudflare Pages → Settings → Variables (functions/_lib/tipos.ts)
const VARIABLES = ['GOOGLE_CLIENT_ID', 'SESION_SECRETO', 'HOJA_URL', 'HOJA_CLAVE', 'TURNSTILE_SECRET'];
const env = Object.fromEntries(VARIABLES.filter(v => process.env[v]).map(v => [v, process.env[v]]));

const MIME = {
  '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8', '.json': 'application/json; charset=utf-8', '.webp': 'image/webp',
  '.png': 'image/png', '.jpg': 'image/jpeg', '.jpeg': 'image/jpeg', '.svg': 'image/svg+xml', '.ico': 'image/x-icon',
  '.woff2': 'font/woff2', '.woff': 'font/woff', '.ttf': 'font/ttf', '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8', '.pdf': 'application/pdf',
};

// ── _headers (formato de Cloudflare Pages: una ruta y debajo sus cabeceras con sangría) ──
function leerCabeceras(archivo) {
  if (!fs.existsSync(archivo)) return [];
  const reglas = [];
  for (const linea of fs.readFileSync(archivo, 'utf8').split(/\r?\n/)) {
    if (!linea.trim() || linea.trim().startsWith('#')) continue;
    if (!/^\s/.test(linea)) {
      const patron = linea.trim();
      const re = new RegExp(`^${patron.split('*').map(p => p.replace(/[.+?^${}()|[\]\\]/g, '\\$&')).join('.*')}$`);
      reglas.push({ re, cabeceras: [] });
    } else if (reglas.length) {
      const i = linea.indexOf(':');
      if (i > 0) reglas.at(-1).cabeceras.push([linea.slice(0, i).trim(), linea.slice(i + 1).trim()]);
    }
  }
  return reglas;
}
const REGLAS = leerCabeceras(path.join(RAIZ, '_headers'));

function cabecerasDe(ruta) {
  const h = new Headers();
  for (const { re, cabeceras } of REGLAS) if (re.test(ruta)) for (const [k, v] of cabeceras) h.set(k, v);
  return h;
}

// ── Archivos estáticos (como Pages: /entrar sirve entrar.html; rutas sin archivo → index.html) ──
function buscarArchivo(ruta) {
  let rel;
  try { rel = decodeURIComponent(ruta); } catch { return null; }
  const candidatos = rel.endsWith('/') ? [`${rel}index.html`] : [rel, `${rel}.html`, `${rel}/index.html`];
  for (const c of candidatos) {
    const absoluto = path.resolve(RAIZ, `.${c}`);
    if (!absoluto.startsWith(RAIZ + path.sep)) return null; // anti path-traversal
    if (path.basename(absoluto) === '_headers') return null;
    if (fs.existsSync(absoluto) && fs.statSync(absoluto).isFile()) return absoluto;
  }
  return null;
}

function servirEstatico(request) {
  const ruta = new URL(request.url).pathname;
  let archivo = buscarArchivo(ruta);
  // sin extensión y sin archivo: es una ruta de la app (SPA)
  if (!archivo && !path.extname(ruta)) archivo = path.join(RAIZ, 'index.html');
  if (!archivo || !fs.existsSync(archivo)) return new Response('not found', { status: 404, headers: { 'content-type': 'text/plain' } });
  const h = cabecerasDe(ruta);
  h.set('content-type', MIME[path.extname(archivo).toLowerCase()] ?? 'application/octet-stream');
  if (!h.has('cache-control')) h.set('cache-control', 'no-cache');
  const stat = fs.statSync(archivo);
  const etag = `"${stat.size.toString(16)}-${Math.floor(stat.mtimeMs).toString(16)}"`;
  h.set('etag', etag);
  if (request.headers.get('if-none-match') === etag) return new Response(null, { status: 304, headers: h });
  h.set('content-length', String(stat.size));
  const cuerpo = request.method === 'HEAD' ? null : Readable.toWeb(fs.createReadStream(archivo));
  return new Response(cuerpo, { status: 200, headers: h });
}

// ── Funciones (functions/_middleware.ts y functions/api/*.ts) ──
const METODOS = { GET: 'onRequestGet', POST: 'onRequestPost', PUT: 'onRequestPut', PATCH: 'onRequestPatch', DELETE: 'onRequestDelete', HEAD: 'onRequestHead', OPTIONS: 'onRequestOptions' };

async function cargarFunciones() {
  const rutas = new Map();
  const dir = path.join(FUNCIONES, 'api');
  for (const nombre of fs.readdirSync(dir)) {
    if (!nombre.endsWith('.ts')) continue;
    rutas.set(`/api/${nombre.slice(0, -3)}`, await import(pathToFileURL(path.join(dir, nombre)).href));
  }
  const middleware = await import(pathToFileURL(path.join(FUNCIONES, '_middleware.ts')).href);
  return { rutas, middleware: middleware.onRequest };
}
const { rutas, middleware } = await cargarFunciones();

function destino(request) {
  const ruta = new URL(request.url).pathname.replace(/\/+$/, '') || '/';
  const modulo = rutas.get(ruta);
  const manejador = modulo && (modulo[METODOS[request.method]] ?? modulo.onRequest);
  return manejador ? () => manejador({ request, env, params: {}, data: {} }) : () => servirEstatico(request);
}

// ── Límite por IP (lo que hacía la regla de Cloudflare): 5 POST a /api/ por minuto → 10 minutos fuera ──
const LIMITE = Number(process.env.LIMITE_POST_POR_MINUTO) || 5;
const intentos = new Map();
function bloqueado(ip, ahora = Date.now()) {
  const r = intentos.get(ip) ?? { desde: ahora, n: 0, hasta: 0 };
  if (r.hasta > ahora) return true;
  if (ahora - r.desde > 60_000) { r.desde = ahora; r.n = 0; }
  r.n++;
  if (r.n > LIMITE) r.hasta = ahora + 10 * 60_000;
  intentos.set(ip, r);
  return r.hasta > ahora;
}
setInterval(() => { const ahora = Date.now(); for (const [ip, r] of intentos) if (r.hasta < ahora && ahora - r.desde > 60_000) intentos.delete(ip); }, 60_000).unref();

// ── Node ⇄ Request/Response ──
function ipDe(req) {
  return String(req.headers['cf-connecting-ip'] ?? req.headers['x-forwarded-for'] ?? req.socket.remoteAddress ?? '').split(',')[0].trim();
}

function aRequest(req) {
  const proto = String(req.headers['x-forwarded-proto'] ?? 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] ?? req.headers.host ?? 'localhost').split(',')[0].trim();
  const base = ORIGEN || `${proto}://${host}`;
  const headers = new Headers();
  for (const [k, v] of Object.entries(req.headers)) {
    if (k.startsWith(':')) continue;
    if (Array.isArray(v)) v.forEach(x => headers.append(k, x)); else if (v !== undefined) headers.set(k, v);
  }
  // functions/api/feedback.ts manda esta IP a Turnstile
  if (!headers.has('cf-connecting-ip')) headers.set('cf-connecting-ip', ipDe(req));
  const conCuerpo = !['GET', 'HEAD'].includes(req.method ?? 'GET');
  return new Request(new URL(req.url ?? '/', base), {
    method: req.method, headers, body: conCuerpo ? Readable.toWeb(req) : undefined, duplex: conCuerpo ? 'half' : undefined,
  });
}

async function enviar(res, respuesta) {
  const cabeceras = {};
  respuesta.headers.forEach((v, k) => { if (k !== 'set-cookie') cabeceras[k] = v; });
  const cookies = respuesta.headers.getSetCookie();
  if (cookies.length) cabeceras['set-cookie'] = cookies;
  res.writeHead(respuesta.status, cabeceras);
  if (!respuesta.body) return res.end();
  Readable.fromWeb(respuesta.body).pipe(res);
}

const servidor = http.createServer(async (req, res) => {
  try {
    if (req.method === 'POST' && req.url?.startsWith('/api/') && bloqueado(ipDe(req))) {
      return enviar(res, new Response(JSON.stringify({ error: 'Demasiados intentos. Espera unos minutos.' }), {
        status: 429, headers: { 'content-type': 'application/json; charset=utf-8', 'retry-after': '600' },
      }));
    }
    const request = aRequest(req);
    const siguiente = destino(request);
    const respuesta = middleware ? await middleware({ request, env, next: siguiente, params: {}, data: {} }) : await siguiente();
    await enviar(res, respuesta);
  } catch (e) {
    console.error('X1', e instanceof Error ? e.stack : e);
    if (!res.headersSent) res.writeHead(500, { 'content-type': 'text/plain' });
    res.end('error');
  }
});

servidor.listen(PUERTO, HOST, () => {
  const faltan = VARIABLES.filter(v => !env[v]);
  console.log(`Systecad beta en http://${HOST}:${PUERTO} (archivos: ${RAIZ})`);
  console.log(ORIGEN ? `Dirección pública: ${ORIGEN}` : 'Aviso: falta ORIGEN_PUBLICO; se usará la dirección que mande el proxy.');
  if (faltan.length) console.log(`Aviso: faltan variables (${faltan.join(', ')}); esas funciones responderán "código C1".`);
});

for (const senal of ['SIGTERM', 'SIGINT']) process.on(senal, () => servidor.close(() => process.exit(0)));
