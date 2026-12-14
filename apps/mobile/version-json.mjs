// Escribe dist/version.json tras el export de la beta: con él, una pestaña
// abierta sabe que hay versión nueva y muestra su resumen (src/beta/novedades.ts).
import { readFile, writeFile } from 'node:fs/promises';

const novedades = JSON.parse(await readFile(new URL('./src/beta/novedades.json', import.meta.url), 'utf8'));
// el número vive en sesion.ts; se lee del texto para no compilar TypeScript aquí
const sesion = await readFile(new URL('./src/beta/sesion.ts', import.meta.url), 'utf8');
const formato = /export const FORMATO_SESION = (\d+);/.exec(sesion);
if (!formato) throw new Error('No encontré FORMATO_SESION en src/beta/sesion.ts');

const publicada = {
  ...novedades.versiones[0],
  // el mismo valor que recibe la app como EXPO_PUBLIC_COMMIT (ver web:build:beta)
  commit: (process.env.CF_PAGES_COMMIT_SHA || 'local').slice(0, 7),
  formatoSesion: Number(formato[1]),
};
// la carpeta de salida se puede cambiar (las pruebas usan una temporal)
const destino = process.argv[2] ? new URL(`file://${process.argv[2].replace(/\/?$/, '/')}`) : new URL('./dist/', import.meta.url);
await writeFile(new URL('version.json', destino), `${JSON.stringify(publicada)}\n`);
console.log(`version.json: v${publicada.version} · ${publicada.commit}`);

// ── Copia sin internet (public/sw.js) ──
// La lista de lo que el service worker guarda al instalarse: la app, MapLibre y
// las fotos del catálogo. Las páginas de entrada y términos no (sin internet no se entra).
import { readdir, stat } from 'node:fs/promises';
const raiz = destino;
const FUERA = new Set(['_headers', 'metadata.json', 'version.json', 'sw.js', 'sw-archivos.json', 'index.html', 'entrar.html', 'entrar.js',
  'terminos.html', 'privacidad.html']);
async function recorrer(carpeta, prefijo = '') {
  const salida = [];
  for (const e of await readdir(new URL(carpeta, raiz), { withFileTypes: true }).catch(() => [])) {
    const ruta = `${prefijo}${e.name}`;
    if (e.isDirectory()) salida.push(...await recorrer(`${carpeta}${e.name}/`, `${ruta}/`));
    else if (!FUERA.has(ruta) && !ruta.endsWith('.map')) salida.push(`/${ruta}`);
  }
  return salida;
}
const archivos = (await recorrer('./')).sort();
await writeFile(new URL('sw-archivos.json', raiz), `${JSON.stringify(archivos)}\n`);
try {
  await stat(new URL('sw.js', raiz));
  const sw = await readFile(new URL('sw.js', raiz), 'utf8');
  await writeFile(new URL('sw.js', raiz), sw.replace('"__VERSION__"', JSON.stringify(`${publicada.version}-${publicada.commit}-${archivos.length}`)));
  console.log(`sw.js: ${archivos.length} archivos para usar sin internet`);
} catch { console.log('sw.js no está en la salida: la beta no se guardará para usar sin internet'); }
