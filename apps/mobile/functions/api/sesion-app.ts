import { verificarGoogle } from '../_lib/google.ts';
import { SinPermiso, atender, error, json, leerCuerpo, requerir } from '../_lib/http.ts';
import { EntradaInvalida } from '../_lib/entrada.ts';
import { estadoTecnico } from '../_lib/tecnicos.ts';
import { DURACION_LARGA_S, firmarSesion } from '../_lib/sesion.ts';
import { variable, type Manejador } from '../_lib/tipos.ts';
import { TERMINOS_VERSION } from '../_lib/terminos.ts';
import { MENSAJE_TERMINOS } from './sesion.ts';

/**
 * Entrar desde la app nativa (APK). Igual que /api/sesion, pero en lugar de dejar
 * una cookie devuelve la sesión firmada para que la app la mande en
 * `Authorization: Bearer`. Dura 30 días: el teléfono es personal y en la torre
 * no siempre hay señal para volver a entrar. Si Josue quita el correo de la lista
 * de técnicos, /api/estado lo saca en la siguiente petición.
 *
 * El ID token lo da "Iniciar sesión con Google" en Android pidiendo como
 * audiencia el mismo cliente web de la beta (GOOGLE_CLIENT_ID), así que se
 * verifica igual que el de la página de entrada.
 *
 * No se revisa Origin: la app no lo manda, y la respuesta (el token) solo la
 * puede leer quien hizo la petición, porque no hay encabezados CORS.
 */
export const onRequestPost: Manejador = contexto => atender(async () => {
  const { env, request } = contexto;
  requerir(env, 'GOOGLE_CLIENT_ID', 'SESION_SECRETO');
  const cuerpo = await leerCuerpo(request) as { credencial?: unknown; acepto?: unknown };
  if (typeof cuerpo?.credencial !== 'string' || cuerpo.credencial.length > 4096) throw new EntradaInvalida('falta la credencial de Google');
  if (cuerpo.acepto !== undefined && cuerpo.acepto !== TERMINOS_VERSION) throw new EntradaInvalida(MENSAJE_TERMINOS);
  const acepto = cuerpo.acepto === TERMINOS_VERSION;
  const { correo } = await verificarGoogle(cuerpo.credencial, variable(env, 'GOOGLE_CLIENT_ID')!);
  const r = await estadoTecnico(env, correo, acepto ? TERMINOS_VERSION : undefined);
  if (!r.registrado) throw new SinPermiso(`${correo} no tiene acceso a la beta. Pide acceso al administrador.`);
  // la app no tiene la versión escrita: se la dice el servidor para que la mande al marcar la casilla
  if (!acepto && r.terminos !== TERMINOS_VERSION) return json({ error: MENSAJE_TERMINOS, codigo: 'TERMINOS', terminos: TERMINOS_VERSION }, 409);
  const token = await firmarSesion(correo, variable(env, 'SESION_SECRETO')!, Date.now(), DURACION_LARGA_S);
  return json({ ok: true, token, nombre: r.nombre, correo });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
