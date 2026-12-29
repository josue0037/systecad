// Puerta de toda la beta: sin sesión válida no se sirve ni la app ni el
// catálogo; solo la página de entrada y lo que ella necesita.
import { error } from './_lib/http.ts';
import { leerSesion } from './_lib/sesion.ts';
import { variable, type Manejador } from './_lib/tipos.ts';

// los términos y el aviso de privacidad se pueden leer antes de entrar
const PUBLICAS = new Set(['/entrar', '/entrar.html', '/entrar.js', '/favicon.ico', '/api/sesion', '/api/sesion-app', '/api/config',
  '/terminos', '/terminos.html', '/privacidad', '/privacidad.html',
  // el service worker no lleva datos: así se actualiza aunque la sesión haya vencido
  '/sw.js',
  // Android lo lee sin sesión para confirmar que el APK es de este sitio (sin barra de direcciones)
  '/.well-known/assetlinks.json']);

export const onRequest: Manejador = async ({ request, env, next }) => {
  const url = new URL(request.url);
  if (PUBLICAS.has(url.pathname)) return next!();
  if (await leerSesion(request, variable(env, 'SESION_SECRETO'))) return next!();
  if (url.pathname.startsWith('/api/')) return error(401, 'Sesión no válida. Vuelve a entrar.');
  return new Response(null, { status: 302, headers: { location: '/entrar', 'cache-control': 'no-store' } });
};
