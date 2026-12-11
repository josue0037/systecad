import { hoja } from '../_lib/hoja.ts';
import { atender, error, json, leerCuerpo, mismoOrigen, quien } from '../_lib/http.ts';
import type { Manejador } from '../_lib/tipos.ts';

const MAX_TOPOLOGIA = 5 * 1024 * 1024;

export const onRequestGet: Manejador = contexto => atender(async () => {
  const correo = await quien(contexto);
  const estado = await hoja(contexto.env, 'topologia_leer', { correo });
  return json(estado);
});

export const onRequestPut: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const correo = await quien(contexto);
  const cuerpo = await leerCuerpo(contexto.request, MAX_TOPOLOGIA) as { revision?: unknown; topologia?: unknown };
  if (typeof cuerpo?.revision !== 'number' || !Number.isSafeInteger(cuerpo.revision) || cuerpo.revision < 0 || !cuerpo.topologia || typeof cuerpo.topologia !== 'object' || Array.isArray(cuerpo.topologia)) {
    return error(400, 'La topología o su revisión no son válidas.');
  }
  const resultado = await hoja<{ ok: boolean; conflicto?: boolean; revision?: number; autor?: string; actualizado?: string }>(contexto.env, 'topologia_guardar', {
    correo, revision: cuerpo.revision, topologia: JSON.stringify(cuerpo.topologia),
  });
  return resultado.conflicto ? json(resultado, 409) : json(resultado);
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
