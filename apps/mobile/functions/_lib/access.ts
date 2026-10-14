// Verifica el token de Cloudflare Access en el servidor. El correo que se
// guarda sale de aquí, nunca de lo que el navegador mande en el cuerpo.

interface Llave { kid: string; kty: string; n: string; e: string; alg?: string }
interface Reclamos { aud?: string | string[]; email?: unknown; exp?: unknown; nbf?: unknown; iss?: unknown }

const VIGENCIA_LLAVES_MS = 60 * 60 * 1000;
let cache: { equipo: string; hasta: number; llaves: Map<string, CryptoKey> } | null = null;

export class AccesoDenegado extends Error {}

function base64url(texto: string): Uint8Array<ArrayBuffer> {
  const b64 = texto.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(texto.length / 4) * 4, '=');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const leerJson = (parte: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(base64url(parte)));

async function llaves(equipo: string, buscar: typeof fetch, ahora: number): Promise<Map<string, CryptoKey>> {
  if (cache && cache.equipo === equipo && cache.hasta > ahora) return cache.llaves;
  const respuesta = await buscar(`https://${equipo}/cdn-cgi/access/certs`);
  if (!respuesta.ok) throw new Error(`certs de Access: HTTP ${respuesta.status}`);
  const { keys } = await respuesta.json() as { keys: Llave[] };
  const mapa = new Map<string, CryptoKey>();
  for (const llave of keys ?? []) {
    if (llave.kty !== 'RSA' || !llave.kid) continue;
    mapa.set(llave.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: llave.n, e: llave.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
  }
  cache = { equipo, hasta: ahora + VIGENCIA_LLAVES_MS, llaves: mapa };
  return mapa;
}

/** Devuelve el correo verificado de quien hace la petición o lanza AccesoDenegado. */
export async function verificarAccess(token: string | null, equipo: string, aud: string,
  opciones: { buscar?: typeof fetch; ahora?: number } = {}): Promise<string> {
  const ahora = opciones.ahora ?? Date.now();
  if (!token) throw new AccesoDenegado('sin token de Access');
  const partes = token.split('.');
  if (partes.length !== 3) throw new AccesoDenegado('token mal formado');
  let cabecera: Record<string, unknown>, reclamos: Reclamos;
  try { cabecera = leerJson(partes[0]); reclamos = leerJson(partes[1]) as Reclamos; } catch { throw new AccesoDenegado('token ilegible'); }
  if (cabecera.alg !== 'RS256' || typeof cabecera.kid !== 'string') throw new AccesoDenegado('algoritmo no permitido');

  let llave = (await llaves(equipo, opciones.buscar ?? fetch, ahora)).get(cabecera.kid);
  if (!llave) {
    // Access rota sus llaves: si no está, se vuelve a pedir la lista una vez.
    cache = null;
    llave = (await llaves(equipo, opciones.buscar ?? fetch, ahora)).get(cabecera.kid);
  }
  if (!llave) throw new AccesoDenegado('llave desconocida');
  const firmaValida = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', llave, base64url(partes[2]),
    new TextEncoder().encode(`${partes[0]}.${partes[1]}`));
  if (!firmaValida) throw new AccesoDenegado('firma inválida');

  const segundos = ahora / 1000;
  const auds = Array.isArray(reclamos.aud) ? reclamos.aud : [reclamos.aud];
  if (!auds.includes(aud)) throw new AccesoDenegado('aud distinto');
  if (reclamos.iss !== `https://${equipo}`) throw new AccesoDenegado('emisor distinto');
  if (typeof reclamos.exp !== 'number' || reclamos.exp < segundos) throw new AccesoDenegado('token vencido');
  if (typeof reclamos.nbf === 'number' && reclamos.nbf > segundos + 60) throw new AccesoDenegado('token aún no válido');
  if (typeof reclamos.email !== 'string' || !reclamos.email.includes('@')) throw new AccesoDenegado('token sin correo');
  return reclamos.email.toLowerCase();
}

/** Solo para pruebas. */
export function olvidarLlaves() { cache = null; }
