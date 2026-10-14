import { Limite, SinPermiso, requerir } from './http.ts';
import { variable, type Entorno } from './tipos.ts';

/**
 * Habla con el Apps Script de la hoja. La clave vive solo en el servidor;
 * el navegador nunca ve la URL ni la clave.
 */
export async function hoja<T>(env: Entorno, accion: string, datos: Record<string, unknown>, buscar: typeof fetch = fetch): Promise<T> {
  requerir(env, 'HOJA_URL', 'HOJA_CLAVE');
  const r = await buscar(variable(env, 'HOJA_URL')!, {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ clave: variable(env, 'HOJA_CLAVE'), accion, ...datos }),
    redirect: 'follow',
  });
  if (!r.ok) throw new Error(`hoja: HTTP ${r.status}`);
  const respuesta = await r.json() as { ok?: boolean; error?: string; codigo?: string } & T;
  if (!respuesta.ok) {
    if (respuesta.codigo === 'LIMITE') throw new Limite(respuesta.error ?? 'Llegaste al límite de envíos de hoy.');
    if (respuesta.codigo === 'SIN_PERMISO') throw new SinPermiso(respuesta.error ?? 'No tienes permiso para validar fichas.');
    throw new Error(`hoja: ${respuesta.error ?? 'respuesta sin ok'}`);
  }
  return respuesta;
}
