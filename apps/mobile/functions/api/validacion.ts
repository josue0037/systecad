import { celda, leerValidacion } from '../_lib/entrada.ts';
import { hoja } from '../_lib/hoja.ts';
import { SinPermiso, atender, error, json, leerCuerpo, mismoOrigen, quien } from '../_lib/http.ts';
import { servidor, usaServidor } from '../_lib/servidor.ts';
import type { Manejador } from '../_lib/tipos.ts';

/**
 * Registra que un validador aprobó o rechazó una ficha en revisión. El permiso
 * lo decide la hoja (pestaña Tecnicos) con el correo verificado; mostrar los
 * botones desde el inspector del navegador no sirve de nada.
 */
export const onRequestPost: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const correo = await quien(contexto);
  const datos = leerValidacion(await leerCuerpo(contexto.request));
  if (usaServidor(contexto.env)) {
    // el permiso y el nombre siguen saliendo de Tecnicos en la hoja
    const t = await hoja<{ nombre?: unknown; validador?: unknown }>(contexto.env, 'estado', { correo });
    if (t.validador !== true) throw new SinPermiso('Tu correo no tiene permiso de validador.');
    await servidor(contexto.env, 'validaciones', {
      correo,
      nombre: typeof t.nombre === 'string' && t.nombre ? t.nombre.slice(0, 120) : correo,
      ficha: datos.ficha,
      decision: datos.decision,
      motivo: datos.motivo,
      version: datos.version,
    });
    return json({ ok: true });
  }
  await hoja(contexto.env, 'validacion', {
    correo,
    ficha: datos.ficha,
    decision: datos.decision,
    motivo: celda(datos.motivo),
    version: celda(datos.version),
  });
  return json({ ok: true });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
