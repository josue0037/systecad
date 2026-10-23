import { TokenInvalido, verificarJwt } from './jwt.ts';

const LLAVES_GOOGLE = 'https://www.googleapis.com/oauth2/v3/certs';
const EMISORES = ['accounts.google.com', 'https://accounts.google.com'];

/** Verifica el ID token de "Iniciar sesión con Google" y devuelve el correo verificado. */
export async function verificarGoogle(credencial: string, clientId: string, buscar?: typeof fetch): Promise<{ correo: string; nombre?: string }> {
  const r = await verificarJwt(credencial, { llaves: LLAVES_GOOGLE, emisores: EMISORES, aud: clientId, buscar });
  if (typeof r.email !== 'string' || !r.email.includes('@')) throw new TokenInvalido('token sin correo');
  if (r.email_verified !== true) throw new TokenInvalido('correo sin verificar');
  return { correo: r.email.toLowerCase(), nombre: typeof r.name === 'string' ? r.name.slice(0, 80) : undefined };
}
