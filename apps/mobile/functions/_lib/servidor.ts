import { FalloInterno, Limite, requerir } from './http.ts';
import { variable, type Entorno } from './tipos.ts';

/** ¿Ya hay servidor propio configurado? Si no, todo sigue yendo a la hoja. */
export const usaServidor = (env: Entorno) => !!(variable(env, 'SERVIDOR_URL') && variable(env, 'SERVIDOR_CLAVE'));

/** Quién llama, ya verificado (sesión de Google + pestaña Tecnicos); el servidor lo recibe en encabezados. */
export interface TecnicoVerificado { correo: string; nombre: string; validador: boolean }

interface Peticion { metodo?: 'GET' | 'POST'; datos?: unknown; tecnico?: TecnicoVerificado; buscar?: typeof fetch }

/**
 * Llamada cruda a la API del servidor propio (rutas /api/beta). La URL y la
 * clave viven solo aquí; el navegador nunca las ve. Devuelve el estado HTTP
 * y el JSON; si no hay JSON o no hay conexión, lanza el código S1–S3.
 */
export async function pedirServidor(env: Entorno, ruta: string, p: Peticion = {}): Promise<{ status: number; cuerpo: { ok?: boolean; error?: string; codigo?: string } & Record<string, unknown> }> {
  requerir(env, 'SERVIDOR_URL', 'SERVIDOR_CLAVE');
  const base = variable(env, 'SERVIDOR_URL')!.replace(/\/+$/, '');
  const metodo = p.metodo ?? (p.datos === undefined ? 'GET' : 'POST');
  const headers: Record<string, string> = { authorization: `Bearer ${variable(env, 'SERVIDOR_CLAVE')}` };
  if (p.datos !== undefined) headers['content-type'] = 'application/json';
  if (p.tecnico) {
    headers['x-systecad-correo'] = p.tecnico.correo;
    headers['x-systecad-nombre'] = encodeURIComponent(p.tecnico.nombre);
    headers['x-systecad-validador'] = p.tecnico.validador ? '1' : '0';
  }
  let r: Response;
  try {
    r = await (p.buscar ?? fetch)(`${base}/api/beta/${ruta}`, { method: metodo, headers, body: p.datos === undefined ? undefined : JSON.stringify(p.datos) });
  } catch (e) {
    throw new FalloInterno('S1', `servidor: sin conexión (${e instanceof Error ? e.message : e})`);
  }
  if (r.status === 401) throw new FalloInterno('S3', 'servidor: rechazó la clave');
  // si el túnel está caído, Cloudflare responde con una página HTML (502/530)
  const cuerpo = await r.json().catch(() => { throw new FalloInterno('S2', `servidor: HTTP ${r.status} sin JSON`); }) as { ok?: boolean; error?: string; codigo?: string } & Record<string, unknown>;
  return { status: r.status, cuerpo };
}

/**
 * Para guardar feedback y validaciones: responde con la misma forma que el
 * Apps Script ({ ok, error?, codigo? }) y convierte las fallas en códigos.
 */
export async function servidor<T>(env: Entorno, ruta: string, datos?: Record<string, unknown>, buscar: typeof fetch = fetch): Promise<T> {
  const { status, cuerpo } = await pedirServidor(env, ruta, { datos, buscar });
  if (status >= 500 || (status >= 300 && status !== 400)) throw new FalloInterno('S1', `servidor: HTTP ${status}`);
  if (!cuerpo.ok) {
    if (cuerpo.codigo === 'LIMITE') throw new Limite(cuerpo.error ?? 'Llegaste al límite de envíos de hoy.');
    throw new FalloInterno('S4', `servidor: ${cuerpo.error ?? JSON.stringify(cuerpo).slice(0, 200)}`);
  }
  return cuerpo as T;
}
