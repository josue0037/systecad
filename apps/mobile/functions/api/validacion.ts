import { celda, leerValidacion } from '../_lib/entrada.ts';
import { hoja } from '../_lib/hoja.ts';
import { atender, error, json, leerCuerpo, quien } from '../_lib/http.ts';
import type { Manejador } from '../_lib/tipos.ts';

/**
 * Registra que un validador aprobó o rechazó una ficha en revisión. El permiso
 * lo decide la hoja (pestaña Validadores) con el correo verificado; mostrar los
 * botones desde el inspector del navegador no sirve de nada.
 */
export const onRequestPost: Manejador = contexto => atender(async () => {
  const correo = await quien(contexto);
  const datos = leerValidacion(await leerCuerpo(contexto.request));
  await hoja(contexto.env, 'validacion', {
    correo,
    nombre: celda(datos.nombre),
    ficha: datos.ficha,
    decision: datos.decision,
    motivo: celda(datos.motivo),
    version: celda(datos.version),
  });
  return json({ ok: true });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
