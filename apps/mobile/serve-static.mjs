// Serve estático del export web (dist/) — dev guard: corre `pnpm web:build && pnpm web:serve`
// Endurecido: MIME correcto por extensión, 404 para assets inexistentes (no
// re-servir index.html como si fuera un .js), y anti path-traversal.
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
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

function send(res, status, file, contentType) {
  res.writeHead(status, {
    'Content-Type': contentType,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache',
  });
  fs.createReadStream(file).pipe(res);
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
      send(res, 200, resolved, mime[path.extname(resolved).toLowerCase()] ?? 'application/octet-stream');
      return;
    }

    // SPA fallback SOLO para rutas sin extensión (navegación tipo /nodos).
    // Un asset con extensión que no exista responde 404 (evita servir HTML
    // donde el navegador espera JS → pantalla blanca).
    if (!path.extname(url)) {
      const idx = path.join(root, 'index.html');
      if (fs.existsSync(idx)) {
        send(res, 200, idx, mime['.html']);
        return;
      }
    }
    res.writeHead(404, { 'Content-Type': 'text/plain' });
    res.end('not found');
  })
  .listen(port, () => {
    console.log(`📦 COMPUZELLS web admin en http://localhost:${port}`);
  });