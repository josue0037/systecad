import { hoja } from '../_lib/hoja.ts';
import { atender, error, json, quien } from '../_lib/http.ts';
import type { Manejador } from '../_lib/tipos.ts';

interface Pendiente { ficha: string; decision: 'VALIDAR' | 'RECHAZAR'; nombre: string }

/** Quién soy, si puedo validar y qué validaciones esperan publicarse. */
export const onRequestGet: Manejador = contexto => atender(async () => {
  const correo = await quien(contexto);
  const { validador, pendientes } = await hoja<{ validador: boolean; pendientes: Pendiente[] }>(contexto.env, 'estado', { correo });
  return json({ correo, validador: validador === true, pendientes: Array.isArray(pendientes) ? pendientes : [] });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
