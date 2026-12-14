import { atender, error, json, quien } from '../_lib/http.ts';
import { cookieBorrada } from '../_lib/sesion.ts';
import { servidor } from '../_lib/servidor.ts';
import { estadoTecnico } from '../_lib/tecnicos.ts';
import type { Manejador } from '../_lib/tipos.ts';

/**
 * Quién soy (nombre registrado para el correo de la sesión), si puedo validar y
 * qué validaciones esperan publicarse. Si Josue quitó el correo de la lista de
 * técnicos, la sesión se cierra aquí mismo aunque la cookie siga vigente.
 */
export const onRequestGet: Manejador = contexto => atender(async () => {
  const correo = await quien(contexto);
  const t = await estadoTecnico(contexto.env, correo);
  if (!t.registrado) {
    const respuesta = error(401, 'Tu correo ya no está aprobado.');
    respuesta.headers.set('set-cookie', cookieBorrada());
    return respuesta;
  }
  const { pendientes } = await servidor<{ pendientes?: unknown }>(contexto.env, 'validaciones/abiertas');
  return json({ correo, nombre: t.nombre, validador: t.validador, pendientes: Array.isArray(pendientes) ? pendientes : [] });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
