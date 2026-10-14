import { hoja } from '../_lib/hoja.ts';
import { atender, error, json, quien } from '../_lib/http.ts';
import type { Manejador } from '../_lib/tipos.ts';

interface Pendiente { ficha: string; decision: 'VALIDAR' | 'RECHAZAR'; nombre: string }

/** Quién soy (nombre registrado para el correo de la sesión), si puedo validar y qué validaciones esperan publicarse. */
export const onRequestGet: Manejador = contexto => atender(async () => {
  const correo = await quien(contexto);
  const { nombre, validador, pendientes } = await hoja<{ nombre: string; validador: boolean; pendientes: Pendiente[] }>(contexto.env, 'estado', { correo });
  return json({ correo, nombre: typeof nombre === 'string' && nombre ? nombre : correo, validador: validador === true,
    pendientes: Array.isArray(pendientes) ? pendientes : [] });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
