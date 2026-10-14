import { error, json } from '../_lib/http.ts';
import type { Manejador } from '../_lib/tipos.ts';

/** Lo único que necesita la página de entrada: el ID de cliente de Google (es público). */
export const onRequestGet: Manejador = async ({ env }) =>
  env.GOOGLE_CLIENT_ID ? json({ googleClientId: env.GOOGLE_CLIENT_ID }) : error(500, 'Falta configurar el login.');

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
