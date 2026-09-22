// Serve estático del export web (dist/) — dev guard: corre `pnpm web:build && pnpm web:serve`
// Endurecido: MIME correcto por extensión, 404 para assets inexistentes (no
// re-servir index.html como si fuera un .js), anti path-traversal y caché
// explícita (index.html no-store; assets con hash inmutables + ETag/304).
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), 'dist');
const port = Number(process.env.PORT) || 8081;

const mime = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.mjs': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.webp': 'image/webp',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.ttf': 'font/ttf',
  '.map': 'application/json; charset=utf-8',
};

// ETag estable por contenido (hash del archivo) para validación de caché.
function etiquetaEtag(file) {
  const data = fs.readFileSync(file);
  return `"${crypto.createHash('md5').update(data).digest('hex')}"`;
}

/** ¿Es un bundle con hash de Expo (assets inmutables)? Ej: /_expo/static/js/web/{nombre}.{hash}.js */
function esAssetHaseado(url) {
  return /\/_expo\/static\//.test(url) || /[0-9a-h]{16,}\.(?:js|css)$/.test(url);
}

function headersBase(file, contentType, cacheControl, etag) {
  const headers = {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': cacheControl,
  };
  if (etag) headers['ETag'] = etag;
  return headers;
}

function send(res, status, file, contentType, cacheControl, etag) {
  if (etag && reqIfNoneMatch(res, etag)) {
    res.writeHead(304, headersBase(file, contentType, cacheControl, etag));
    res.end();
    return;
  }
  res.writeHead(status, headersBase(file, contentType, cacheControl, etag));
  fs.createReadStream(file).pipe(res);
}

function reqIfNoneMatch(res, etag) {
  return res.req?.headers?.['if-none-match'] === etag;
}

http
  .createServer((req, res) => {
    const raw = (req.url ?? '/').split('?')[0];
    const url = decodeURIComponent(raw);
    const rel = url === '/' ? '/index.html' : url;

    // Anti path-traversal: resolver y verificar que queda dentro de dist/
    const resolved = path.resolve(root, `.${rel}`);
    if (!resolved.startsWith(root + path.sep) && resolved !== root) {
      res.writeHead(403, { 'Content-Type': 'text/plain' });
      res.end('forbidden');
      return;
    }

    if (fs.existsSync(resolved) && fs.statSync(resolved).isFile()) {
      // index.html SIEMPRE no-store (tras un deploy el navegador pide el HTML
      // nuevo, que referencia los hashes inmutables correctos). Assets con hash:
      // caché inmutable + ETag (304). El resto: no-cache.
      const esIndex = resolved === path.join(root, 'index.html');
      const haseado = !esIndex && esAssetHaseado(url);
      send(
        res,
        200,
        resolved,
        mime[path.extname(resolved).toLowerCase()] ?? 'application/octet-stream',
        esIndex ? 'no-store' : haseado ? 'public, max-age=31536000, immutable' : 'no-cache',
        haseado ? etiquetaEtag(resolved) : undefined,
      );
      return;
    }

    // SPA fallback SOLO para rutas sin extensión (navegación tipo /nodos).
    // Un asset con extensión que no exista responde 404 (evita servir HTML
    // donde el navegador espera JS → pantalla blanca).
    if (!path.extname(url)) {
      const idx = path.join(root, 'index.html');
      if (fs.existsSync(idx)) {
        // index.html SIEMPRE no-store: garantiza que tras un deploy el navegador
        // pida el HTML nuevo (que referencia los hashes inmutables correctos).
        send(res, 200, idx, mime['.html'], 'no-store');
        return;
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  })
  .listen(port, () => {
    console.log(`📦 COMPUZELLS web admin en http://localhost:${port}`);
  });