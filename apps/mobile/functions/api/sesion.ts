import { verificarGoogle } from '../_lib/google.ts';
import { hoja } from '../_lib/hoja.ts';
import { SinPermiso, atender, error, json, leerCuerpo, mismoOrigen, requerir } from '../_lib/http.ts';
import { EntradaInvalida } from '../_lib/entrada.ts';
import { cookieSesion, firmarSesion } from '../_lib/sesion.ts';
import { variable, type Manejador } from '../_lib/tipos.ts';

/**
 * Entrar: recibe el ID token de "Iniciar sesión con Google", lo verifica con las
 * llaves de Google y, si el correo está registrado en la pestaña Tecnicos, deja
 * una cookie de sesión firmada (HttpOnly) por 12 horas.
 */
export const onRequestPost: Manejador = contexto => atender(async () => {
  const { env, request } = contexto;
  requerir(env, 'GOOGLE_CLIENT_ID', 'SESION_SECRETO');
  mismoOrigen(request);
  const cuerpo = await leerCuerpo(request) as { credencial?: unknown };
  if (typeof cuerpo?.credencial !== 'string' || cuerpo.credencial.length > 4096) throw new EntradaInvalida('falta la credencial de Google');
  const { correo } = await verificarGoogle(cuerpo.credencial, variable(env, 'GOOGLE_CLIENT_ID')!);
  const { registrado } = await hoja<{ registrado: boolean }>(env, 'estado', { correo });
  if (registrado !== true) throw new SinPermiso(`${correo} no tiene acceso a la beta.`);
  const respuesta = json({ ok: true });
  respuesta.headers.set('set-cookie', cookieSesion(await firmarSesion(correo, variable(env, 'SESION_SECRETO')!)));
  return respuesta;
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
