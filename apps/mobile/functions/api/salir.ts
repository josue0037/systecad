import { atender, error, json, mismoOrigen } from '../_lib/http.ts';
import { cookieBorrada } from '../_lib/sesion.ts';
import type { Manejador } from '../_lib/tipos.ts';

/** Salir: borra la cookie de sesión. */
export const onRequestPost: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const respuesta = json({ ok: true });
  respuesta.headers.set('set-cookie', cookieBorrada());
  return respuesta;
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
