import { AccesoDenegado, atender, error, json, leerCuerpo, mismoOrigen, quien } from '../_lib/http.ts';
import { servidor } from '../_lib/servidor.ts';
import { estadoTecnico } from '../_lib/tecnicos.ts';
import type { Contexto, Manejador } from '../_lib/tipos.ts';

const MAX_TOPOLOGIA = 5 * 1024 * 1024;

/** El lienzo común de Práctica: lo ven y lo editan todos los técnicos registrados. */
async function tecnico(c: Contexto) {
  const { registrado, correo, nombre, validador } = await estadoTecnico(c.env, await quien(c));
  if (!registrado) throw new AccesoDenegado('ya no está en la lista de técnicos');
  return { correo, nombre, validador };
}

export const onRequestGet: Manejador = contexto => atender(async () => {
  await tecnico(contexto);
  const { ok: _ok, ...estado } = await servidor<Record<string, unknown>>(contexto.env, 'practica');
  return json(estado);
});

/** Guarda sobre la revisión que leyó el técnico; si alguien guardó antes, 409 con quién y cuándo. */
export const onRequestPut: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const t = await tecnico(contexto);
  const cuerpo = await leerCuerpo(contexto.request, MAX_TOPOLOGIA) as { revision?: unknown; topologia?: unknown };
  if (typeof cuerpo?.revision !== 'number' || !Number.isSafeInteger(cuerpo.revision) || cuerpo.revision < 0 || !cuerpo.topologia || typeof cuerpo.topologia !== 'object' || Array.isArray(cuerpo.topologia)) {
    return error(400, 'La topología o su revisión no son válidas.');
  }
  const resultado = await servidor<{ ok: boolean; conflicto?: boolean; revision?: number; autor?: string; actualizado?: string }>(
    contexto.env, 'practica', { revision: cuerpo.revision, topologia: cuerpo.topologia }, fetch, t);
  return resultado.conflicto ? json(resultado, 409) : json(resultado);
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
