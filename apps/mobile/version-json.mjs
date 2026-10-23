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
