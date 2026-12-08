import { FalloInterno, Limite, requerir } from './http.ts';
import { variable, type Entorno } from './tipos.ts';

/** ¿Ya hay servidor propio configurado? Si no, todo sigue yendo a la hoja. */
export const usaServidor = (env: Entorno) => !!(variable(env, 'SERVIDOR_URL') && variable(env, 'SERVIDOR_CLAVE'));

/**
 * Habla con la API del servidor propio (rutas /api/beta). Como con la hoja,
 * la URL y la clave viven solo aquí; el navegador nunca las ve.
 * Responde con la misma forma que el Apps Script: { ok, error?, codigo? }.
 */
export async function servidor<T>(env: Entorno, ruta: string, datos?: Record<string, unknown>, buscar: typeof fetch = fetch): Promise<T> {
  requerir(env, 'SERVIDOR_URL', 'SERVIDOR_CLAVE');
  const base = variable(env, 'SERVIDOR_URL')!.replace(/\/+$/, '');
  let r: Response;
  try {
    r = await buscar(`${base}/api/beta/${ruta}`, {
      method: datos ? 'POST' : 'GET',
      headers: { authorization: `Bearer ${variable(env, 'SERVIDOR_CLAVE')}`, ...(datos ? { 'content-type': 'application/json' } : {}) },
      body: datos ? JSON.stringify(datos) : undefined,
    });
  } catch (e) {
    throw new FalloInterno('S1', `servidor: sin conexión (${e instanceof Error ? e.message : e})`);
  }
  if (r.status === 401) throw new FalloInterno('S3', 'servidor: rechazó la clave');
  // si el túnel está caído, Cloudflare responde con una página HTML (502/530)
  const respuesta = await r.json().catch(() => { throw new FalloInterno('S2', `servidor: HTTP ${r.status} sin JSON`); }) as { ok?: boolean; error?: string; codigo?: string } & T;
  if (!r.ok && r.status !== 400) throw new FalloInterno('S1', `servidor: HTTP ${r.status}`);
  if (!respuesta.ok) {
    if (respuesta.codigo === 'LIMITE') throw new Limite(respuesta.error ?? 'Llegaste al límite de envíos de hoy.');
    throw new FalloInterno('S4', `servidor: ${respuesta.error ?? JSON.stringify(respuesta).slice(0, 200)}`);
  }
  return respuesta;
}
