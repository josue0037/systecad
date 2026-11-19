import { TokenInvalido } from './jwt.ts';
import { leerSesion } from './sesion.ts';
import { EntradaInvalida, MAX_CUERPO } from './entrada.ts';
import { VersionDistinta, NodoBorrado, TopeNodos, NoEncontrado } from './almacenNube.ts';
import { variable, type Contexto, type Entorno } from './tipos.ts';

export const json = (datos: unknown, status = 200) => new Response(JSON.stringify(datos), {
  status,
  headers: { 'content-type': 'application/json; charset=utf-8', 'cache-control': 'no-store' },
});

export const error = (status: number, mensaje: string) => json({ error: mensaje }, status);

export class FaltaConfiguracion extends Error {}

/**
 * Falla de la configuración o de un servicio externo. El código sale en la
 * respuesta (sin detalles) para poder diagnosticar sin los logs; la tabla
 * está en docs/beta/configuracion.md.
 */
export class FalloInterno extends Error {
  readonly codigo: string;
  constructor(codigo: string, mensaje: string) { super(mensaje); this.codigo = codigo; }
}

export function requerir(env: Entorno, ...claves: (keyof Entorno)[]) {
  const faltan = claves.filter(c => !variable(env, c));
  if (faltan.length) throw new FaltaConfiguracion(`faltan variables: ${faltan.join(', ')}`);
}

export class AccesoDenegado extends Error {}

/** Correo verificado de quien llama, sacado de la cookie de sesión firmada. */
export async function quien({ request, env }: Contexto): Promise<string> {
  requerir(env, 'SESION_SECRETO');
  const sesion = await leerSesion(request, variable(env, 'SESION_SECRETO'));
  if (!sesion) throw new AccesoDenegado('sin sesión');
  return sesion.correo;
}

/** Las peticiones que cambian algo solo se aceptan desde la propia beta. */
export function mismoOrigen(request: Request) {
  const origen = request.headers.get('origin');
  if (origen !== new URL(request.url).origin) throw new OrigenAjeno();
}

export class OrigenAjeno extends Error {}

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
    if (e instanceof AccesoDenegado || e instanceof TokenInvalido) return error(401, 'Sesión no válida. Vuelve a entrar.');
    if (e instanceof OrigenAjeno) return error(403, 'Origen no permitido.');
    if (e instanceof CuerpoGrande) return error(413, 'El envío es demasiado grande.');
    if (e instanceof EntradaInvalida) return error(400, e.message);
    if (e instanceof BotDetectado) return error(403, 'No pudimos confirmar que eres una persona. Intenta de nuevo.');
    if (e instanceof SinPermiso) return error(403, e.message);
    if (e instanceof Limite) return error(429, e.message);
    // Errores de nube (almacenNube)
    if (e instanceof VersionDistinta) return json({ tipo: 'conflicto', version: e.version, actualizado: e.actualizado }, 409);
    if (e instanceof NodoBorrado) return json({ tipo: 'borrado', borrado: e.fecha }, 410);
    if (e instanceof TopeNodos) return error(409, e.message);
    if (e instanceof NoEncontrado) return error(404, e.message);
    const codigo = e instanceof FaltaConfiguracion ? 'C1' : e instanceof FalloInterno ? e.codigo : 'X1';
    console.error(codigo, e instanceof Error ? e.message : e);
    return error(500, `No se pudo completar (código ${codigo}). Intenta más tarde.`);
  }
}

export class BotDetectado extends Error {}
export class SinPermiso extends Error {}
export class Limite extends Error {}
