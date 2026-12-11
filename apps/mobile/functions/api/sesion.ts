import { verificarGoogle } from '../_lib/google.ts';
import { hoja } from '../_lib/hoja.ts';
import { SinPermiso, atender, error, json, leerCuerpo, mismoOrigen, requerir } from '../_lib/http.ts';
import { EntradaInvalida } from '../_lib/entrada.ts';
import { DURACION_LARGA_S, DURACION_S, cookieSesion, firmarSesion } from '../_lib/sesion.ts';
import { variable, type Manejador } from '../_lib/tipos.ts';
import { TERMINOS_VERSION } from '../_lib/terminos.ts';

export const MENSAJE_TERMINOS = 'Para entrar, marca que estás de acuerdo con los Términos de uso y el Aviso de privacidad.';

/**
 * Entrar: recibe el ID token de "Iniciar sesión con Google", lo verifica con las
 * llaves de Google y, si el correo está registrado en la pestaña Tecnicos, deja
 * una cookie de sesión firmada (HttpOnly): 12 horas, o 30 días si el técnico
 * marcó "Mantener la sesión abierta en este equipo".
 *
 * Los términos se piden solo cuando hacen falta: si la hoja dice que el correo
 * ya aceptó la versión vigente, se entra sin la casilla. Si no (primera vez o
 * términos nuevos), responde 409 con codigo TERMINOS y la página muestra la casilla.
 */
export const onRequestPost: Manejador = contexto => atender(async () => {
  const { env, request } = contexto;
  requerir(env, 'GOOGLE_CLIENT_ID', 'SESION_SECRETO');
  mismoOrigen(request);
  const cuerpo = await leerCuerpo(request) as { credencial?: unknown; acepto?: unknown; mantener?: unknown };
  if (typeof cuerpo?.credencial !== 'string' || cuerpo.credencial.length > 4096) throw new EntradaInvalida('falta la credencial de Google');
  if (cuerpo.acepto !== undefined && cuerpo.acepto !== TERMINOS_VERSION) throw new EntradaInvalida(MENSAJE_TERMINOS);
  const acepto = cuerpo.acepto === TERMINOS_VERSION;
  const { correo } = await verificarGoogle(cuerpo.credencial, variable(env, 'GOOGLE_CLIENT_ID')!);
  // si aceptó ahora, la hoja anota en Tecnicos qué versión y cuándo; además dice qué versión aceptó antes
  const r = await hoja<{ registrado: boolean; nombre?: unknown; terminos?: unknown }>(env, 'estado', acepto ? { correo, acepto: TERMINOS_VERSION } : { correo });
  if (r.registrado !== true) throw new SinPermiso(`${correo} no tiene acceso a la beta. Pide acceso al administrador.`);
  // sin "Estoy de acuerdo" con la versión vigente de los términos no se entra
  if (!acepto && r.terminos !== TERMINOS_VERSION) return json({ error: MENSAJE_TERMINOS, codigo: 'TERMINOS' }, 409);
  const duracion = cuerpo.mantener === true ? DURACION_LARGA_S : DURACION_S;
  const nombre = typeof r.nombre === 'string' && r.nombre ? r.nombre : correo;
  const respuesta = json({ ok: true, nombre, correo });
  respuesta.headers.set('set-cookie', cookieSesion(await firmarSesion(correo, variable(env, 'SESION_SECRETO')!, Date.now(), duracion), duracion));
  return respuesta;
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
