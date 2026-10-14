import { AccesoDenegado, verificarAccess } from './access.ts';
import { EntradaInvalida, MAX_CUERPO } from './entrada.ts';
import type { Contexto, Entorno } from './tipos.ts';

export const json = (datos: unknown, status = 200) => new Response(JSON.stringify(datos), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

export const error = (status: number, mensaje: string) => json({ error: mensaje }, status);

export class FaltaConfiguracion extends Error {}

export function requerir(env: Entorno, ...claves: (keyof Entorno)[]) {
  const faltan = claves.filter(c => !env[c]);
  if (faltan.length) throw new FaltaConfiguracion(`faltan variables: ${faltan.join(', ')}`);
}

/** Correo verificado de quien llama. */
export async function quien({ request, env }: Contexto): Promise<string> {
  requerir(env, 'ACCESS_TEAM_DOMAIN', 'ACCESS_AUD');
  return verificarAccess(request.headers.get('cf-access-jwt-assertion'), env.ACCESS_TEAM_DOMAIN!, env.ACCESS_AUD!);
}

/** Lee un cuerpo JSON pequeño; rechaza otros tipos y tamaños. */
export async function leerCuerpo(request: Request): Promise<unknown> {
  if (!(request.headers.get('content-type') ?? '').toLowerCase().startsWith('application/json')) throw new EntradaInvalida('se espera JSON');
  const declarado = Number(request.headers.get('content-length') ?? '0');
  if (declarado > MAX_CUERPO) throw new CuerpoGrande();
  const crudo = await request.text();
  if (new TextEncoder().encode(crudo).length > MAX_CUERPO) throw new CuerpoGrande();
  try { return JSON.parse(crudo); } catch { throw new EntradaInvalida('JSON no válido'); }
}

export class CuerpoGrande extends Error {}

/** Convierte los errores conocidos en respuestas sin filtrar detalles internos. */
export async function atender(fn: () => Promise<Response>): Promise<Response> {
  try {
    return await fn();
  } catch (e) {
    if (e instanceof AccesoDenegado) return error(401, 'Sesión no válida. Vuelve a entrar.');
    if (e instanceof CuerpoGrande) return error(413, 'El envío es demasiado grande.');
    if (e instanceof EntradaInvalida) return error(400, e.message);
    if (e instanceof BotDetectado) return error(403, 'No pudimos confirmar que eres una persona. Intenta de nuevo.');
    if (e instanceof SinPermiso) return error(403, e.message);
    if (e instanceof Limite) return error(429, e.message);
    if (e instanceof FaltaConfiguracion) console.error(e.message);
    else console.error(e);
    return error(500, 'No se pudo completar. Intenta más tarde.');
  }
}

export class BotDetectado extends Error {}
export class SinPermiso extends Error {}
export class Limite extends Error {}
