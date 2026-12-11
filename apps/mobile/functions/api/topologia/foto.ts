import { hoja } from '../../_lib/hoja.ts';
import { atender, error, json, leerCuerpo, mismoOrigen, quien } from '../../_lib/http.ts';
import type { Manejador } from '../../_lib/tipos.ts';

const MAX_FOTO = 1024 * 1024;
const MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);

export const onRequestGet: Manejador = contexto => atender(async () => {
  const correo = await quien(contexto);
  const id = new URL(contexto.request.url).searchParams.get('id') ?? '';
  if (!/^[a-zA-Z0-9_-]{10,100}$/.test(id)) return error(400, 'La foto no es válida.');
  const foto = await hoja<{ mime: string; base64: string }>(contexto.env, 'topologia_foto_leer', { correo, id });
  if (!MIME.has(foto.mime) || typeof foto.base64 !== 'string') return error(404, 'No se encontró la foto.');
  const bytes = Uint8Array.from(atob(foto.base64), c => c.charCodeAt(0));
  return new Response(bytes, { headers: { 'content-type': foto.mime, 'cache-control': 'private, no-store', 'x-content-type-options': 'nosniff' } });
});

export const onRequestPost: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const correo = await quien(contexto);
  const cuerpo = await leerCuerpo(contexto.request, MAX_FOTO) as { data?: unknown };
  if (typeof cuerpo?.data !== 'string' || cuerpo.data.length > MAX_FOTO) return error(400, 'La foto debe pesar menos de 750 KB.');
  const match = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/]+={0,2})$/.exec(cuerpo.data);
  if (!match) return error(400, 'Usa una foto JPG, PNG o WebP.');
  const guardada = await hoja<{ id: string }>(contexto.env, 'topologia_foto_guardar', { correo, mime: match[1], base64: match[2] });
  return json({ id: guardada.id, uri: `/api/topologia/foto?id=${encodeURIComponent(guardada.id)}` });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
