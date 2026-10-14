import { BotDetectado, requerir } from './http.ts';
import { variable, type Entorno } from './tipos.ts';

/** Verifica el token de Turnstile con Cloudflare; sin token válido no pasa. */
export async function verificarTurnstile(env: Entorno, token: string | undefined, ip: string | null, buscar: typeof fetch = fetch) {
  requerir(env, 'TURNSTILE_SECRET');
  if (!token) throw new BotDetectado();
  const form = new FormData();
  form.set('secret', variable(env, 'TURNSTILE_SECRET')!);
  form.set('response', token);
  if (ip) form.set('remoteip', ip);
  const r = await buscar('https://challenges.cloudflare.com/turnstile/v0/siteverify', { method: 'POST', body: form });
  const datos = await r.json() as { success?: boolean };
  if (!datos.success) throw new BotDetectado();
}
