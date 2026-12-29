// Cookie de sesión propia, firmada con HMAC. Es HttpOnly: el JavaScript del
// navegador no la puede leer ni cambiar, y sin la firma correcta no sirve.
import { base64url } from './jwt.ts';

export const COOKIE = '__Host-systecad';
/** Sesión normal (equipo compartido): 12 horas. */
export const DURACION_S = 12 * 60 * 60;
/** "Mantener la sesión abierta en este equipo": 30 días. */
export const DURACION_LARGA_S = 30 * 24 * 60 * 60;

export interface Sesion { correo: string; exp: number }

const texto = new TextEncoder();
const aB64 = (bytes: Uint8Array) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

async function llave(secreto: string) {
  return crypto.subtle.importKey('raw', texto.encode(secreto), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify']);
}

export async function firmarSesion(correo: string, secreto: string, ahora = Date.now(), duracion = DURACION_S): Promise<string> {
  const datos = aB64(texto.encode(JSON.stringify({ correo, exp: Math.floor(ahora / 1000) + duracion })));
  const firma = new Uint8Array(await crypto.subtle.sign('HMAC', await llave(secreto), texto.encode(datos)));
  return `${datos}.${aB64(firma)}`;
}

/**
 * La app nativa no tiene cookie de navegador: manda la misma sesión firmada en
 * `Authorization: Bearer`. Ese encabezado no lo pone solo el navegador en una
 * petición desde otro sitio, así que no abre la puerta a falsificaciones.
 */
export function tokenBearer(request: Request): string | null {
  const m = /^Bearer\s+([A-Za-z0-9_-]+\.[A-Za-z0-9_-]+)$/.exec(request.headers.get('authorization') ?? '');
  return m ? m[1] : null;
}

export async function leerSesion(request: Request, secreto: string | undefined, ahora = Date.now()): Promise<Sesion | null> {
  if (!secreto || secreto.length < 32) return null;
  const valor = tokenBearer(request)
    ?? (request.headers.get('cookie') ?? '').split(/;\s*/).find(c => c.startsWith(`${COOKIE}=`))?.slice(COOKIE.length + 1);
  if (!valor) return null;
  const [datos, firma, sobra] = valor.split('.');
  if (!datos || !firma || sobra !== undefined) return null;
  try {
    if (!await crypto.subtle.verify('HMAC', await llave(secreto), base64url(firma), texto.encode(datos))) return null;
    const s = JSON.parse(new TextDecoder().decode(base64url(datos))) as Partial<Sesion>;
    if (typeof s.correo !== 'string' || typeof s.exp !== 'number' || s.exp < ahora / 1000) return null;
    return { correo: s.correo, exp: s.exp };
  } catch {
    return null;
  }
}

export const cookieSesion = (valor: string, duracion = DURACION_S) => `${COOKIE}=${valor}; Path=/; Max-Age=${duracion}; HttpOnly; Secure; SameSite=Strict`;
export const cookieBorrada = () => `${COOKIE}=; Path=/; Max-Age=0; HttpOnly; Secure; SameSite=Strict`;
