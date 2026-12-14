import { FalloInterno, Limite, SinPermiso, requerir } from './http.ts';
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
  if (!r.ok) throw new FalloInterno('H1', `hoja: HTTP ${r.status}`);
  // si el script no está publicado para "Cualquier usuario", Google responde con una página de inicio de sesión
  const respuesta = await r.json().catch(() => { throw new FalloInterno('H2', 'hoja: la respuesta no es JSON'); }) as { ok?: boolean; error?: string; codigo?: string } & T;
  if (!respuesta.ok) {
    if (respuesta.codigo === 'LIMITE') throw new Limite(respuesta.error ?? 'Llegaste al límite de envíos de hoy.');
    if (respuesta.codigo === 'SIN_PERMISO') throw new SinPermiso(respuesta.error ?? 'No tienes permiso para validar fichas.');
    if (respuesta.error === 'clave') throw new FalloInterno('H3', 'hoja: rechazó la clave');
    // el script publicado es anterior a esta acción: falta pegar Codigo.gs y publicar una versión nueva
    if (respuesta.error === 'acción desconocida') {
      // el final del ID de la implementación (no es secreto sin la clave) para compararlo con Administrar implementaciones
      const id = variable(env, 'HOJA_URL')!.match(/\/s\/([^/]+)\//)?.[1] ?? '';
      throw new FalloInterno(id ? `H5, implementación …${id.slice(-6)}` : 'H5', `hoja: el script no conoce "${accion}"`);
    }
    throw new FalloInterno('H4', `hoja: ${respuesta.error ?? 'respuesta sin ok'}`);
  }
  return respuesta;
}
