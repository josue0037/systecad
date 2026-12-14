import { leerValidacion } from '../_lib/entrada.ts';
import { SinPermiso, atender, error, json, leerCuerpo, mismoOrigen, quien } from '../_lib/http.ts';
import { servidor } from '../_lib/servidor.ts';
import { estadoTecnico } from '../_lib/tecnicos.ts';
import type { Manejador } from '../_lib/tipos.ts';

/**
 * Registra que un validador aprobó o rechazó una ficha en revisión. El permiso
 * lo decide la lista de técnicos del servidor con el correo verificado;
 * mostrar los botones desde el inspector del navegador no sirve de nada.
 */
export const onRequestPost: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const correo = await quien(contexto);
  const datos = leerValidacion(await leerCuerpo(contexto.request));
  const t = await estadoTecnico(contexto.env, correo);
  if (!t.validador) throw new SinPermiso('Tu correo no tiene permiso de validador.');
  await servidor(contexto.env, 'validaciones', {
    correo,
    nombre: t.nombre,
    ficha: datos.ficha,
    decision: datos.decision,
    motivo: datos.motivo,
    version: datos.version,
  });
  return json({ ok: true });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
