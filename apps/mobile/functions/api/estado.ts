import { hoja } from '../_lib/hoja.ts';
import { atender, error, json, quien } from '../_lib/http.ts';
import { cookieBorrada } from '../_lib/sesion.ts';
import { servidor, usaServidor } from '../_lib/servidor.ts';
import type { Manejador } from '../_lib/tipos.ts';

interface Pendiente { ficha: string; decision: 'VALIDAR' | 'RECHAZAR'; nombre: string }
interface Respuesta { registrado: boolean; nombre: string; validador: boolean; pendientes: Pendiente[] }

/**
 * Quién soy (nombre registrado para el correo de la sesión), si puedo validar y
 * qué validaciones esperan publicarse. Si Josue quitó el correo de Tecnicos, la
 * sesión se cierra aquí mismo aunque la cookie siga vigente.
 */
export const onRequestGet: Manejador = contexto => atender(async () => {
  const correo = await quien(contexto);
  const r = await hoja<Respuesta>(contexto.env, 'estado', { correo });
  if (r.registrado !== true) {
    const respuesta = error(401, 'Tu correo ya no está aprobado.');
    respuesta.headers.set('set-cookie', cookieBorrada());
    return respuesta;
  }
  // con servidor propio, las validaciones por publicar viven allá
  const pendientes = usaServidor(contexto.env) ? (await servidor<{ pendientes?: unknown }>(contexto.env, 'validaciones/abiertas')).pendientes : r.pendientes;
  return json({ correo, nombre: typeof r.nombre === 'string' && r.nombre ? r.nombre : correo, validador: r.validador === true,
    pendientes: Array.isArray(pendientes) ? pendientes : [] });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
