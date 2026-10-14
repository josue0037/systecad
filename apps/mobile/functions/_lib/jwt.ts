// Verificación de tokens RS256 contra las llaves públicas del emisor (JWKS).

interface Llave { kid: string; kty: string; n: string; e: string }
export interface Reclamos { aud?: string | string[]; iss?: unknown; exp?: unknown; nbf?: unknown; [clave: string]: unknown }

const VIGENCIA_LLAVES_MS = 60 * 60 * 1000;
const cache = new Map<string, { hasta: number; llaves: Map<string, CryptoKey> }>();

export class TokenInvalido extends Error {}

export function base64url(texto: string): Uint8Array<ArrayBuffer> {
  const b64 = texto.replace(/-/g, '+').replace(/_/g, '/').padEnd(Math.ceil(texto.length / 4) * 4, '=');
  const bin = atob(b64);
  const bytes = new Uint8Array(bin.length);
  for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
  return bytes;
}

const leerJson = (parte: string): Record<string, unknown> => JSON.parse(new TextDecoder().decode(base64url(parte)));

async function llaves(url: string, buscar: typeof fetch, ahora: number, forzar: boolean): Promise<Map<string, CryptoKey>> {
  const guardadas = cache.get(url);
  if (guardadas && guardadas.hasta > ahora && !forzar) return guardadas.llaves;
  const respuesta = await buscar(url);
  if (!respuesta.ok) throw new Error(`llaves ${url}: HTTP ${respuesta.status}`);
  const { keys } = await respuesta.json() as { keys: Llave[] };
  const mapa = new Map<string, CryptoKey>();
  for (const llave of keys ?? []) {
    if (llave.kty !== 'RSA' || !llave.kid) continue;
    mapa.set(llave.kid, await crypto.subtle.importKey('jwk', { kty: 'RSA', n: llave.n, e: llave.e, alg: 'RS256', ext: true },
      { name: 'RSASSA-PKCS1-v1_5', hash: 'SHA-256' }, false, ['verify']));
  }
  cache.set(url, { hasta: ahora + VIGENCIA_LLAVES_MS, llaves: mapa });
  return mapa;
}

/** Verifica firma, emisor, audiencia y vigencia; devuelve los reclamos. */
export async function verificarJwt(token: string | null | undefined, opciones: {
  llaves: string; emisores: string[]; aud: string; buscar?: typeof fetch; ahora?: number;
}): Promise<Reclamos> {
  const ahora = opciones.ahora ?? Date.now();
  const buscar = opciones.buscar ?? fetch;
  if (!token) throw new TokenInvalido('sin token');
  const partes = token.split('.');
  if (partes.length !== 3) throw new TokenInvalido('token mal formado');
  let cabecera: Record<string, unknown>, reclamos: Reclamos;
  try { cabecera = leerJson(partes[0]); reclamos = leerJson(partes[1]) as Reclamos; } catch { throw new TokenInvalido('token ilegible'); }
  if (cabecera.alg !== 'RS256' || typeof cabecera.kid !== 'string') throw new TokenInvalido('algoritmo no permitido');

  let llave = (await llaves(opciones.llaves, buscar, ahora, false)).get(cabecera.kid);
  // el emisor rota sus llaves: si no está, se vuelve a pedir la lista una vez
  if (!llave) llave = (await llaves(opciones.llaves, buscar, ahora, true)).get(cabecera.kid);
  if (!llave) throw new TokenInvalido('llave desconocida');
  const firmaValida = await crypto.subtle.verify('RSASSA-PKCS1-v1_5', llave, base64url(partes[2]),
    new TextEncoder().encode(`${partes[0]}.${partes[1]}`));
  if (!firmaValida) throw new TokenInvalido('firma inválida');

  const segundos = ahora / 1000;
  const auds = Array.isArray(reclamos.aud) ? reclamos.aud : [reclamos.aud];
  if (!auds.includes(opciones.aud)) throw new TokenInvalido('aud distinto');
  if (!opciones.emisores.includes(reclamos.iss as string)) throw new TokenInvalido('emisor distinto');
  if (typeof reclamos.exp !== 'number' || reclamos.exp < segundos) throw new TokenInvalido('token vencido');
  if (typeof reclamos.nbf === 'number' && reclamos.nbf > segundos + 60) throw new TokenInvalido('token aún no válido');
  return reclamos;
}

/** Solo para pruebas. */
export function olvidarLlaves() { cache.clear(); }
