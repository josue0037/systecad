import { AccesoDenegado, atender, error, json, leerCuerpo, mismoOrigen, quien } from '../../_lib/http.ts';
import { pedirServidor, servidor } from '../../_lib/servidor.ts';
import { estadoTecnico } from '../../_lib/tecnicos.ts';
import type { Contexto, Manejador } from '../../_lib/tipos.ts';

const MAX_FOTO = 1024 * 1024;
const MIME = new Set(['image/jpeg', 'image/png', 'image/webp']);
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

async function tecnico(c: Contexto) {
  const { registrado, correo, nombre, validador } = await estadoTecnico(c.env, await quien(c));
  if (!registrado) throw new AccesoDenegado('ya no está en la lista de técnicos');
  return { correo, nombre, validador };
}

/** Las fotos del lienzo de Práctica se guardan en el servidor; solo las ve quien tiene sesión aprobada. */
export const onRequestGet: Manejador = contexto => atender(async () => {
  await tecnico(contexto);
  const id = new URL(contexto.request.url).searchParams.get('id') ?? '';
  if (!ID.test(id)) return error(404, 'No se encontró la foto.');
  const { status, cuerpo } = await pedirServidor(contexto.env, `practica/fotos/${id}`);
  if (status === 404) return error(404, 'No se encontró la foto.');
  if (status !== 200 || !MIME.has(cuerpo.mime as string) || typeof cuerpo.base64 !== 'string') return error(502, 'No se pudo completar (código S1). Intenta más tarde.');
  const bytes = Uint8Array.from(atob(cuerpo.base64), c => c.charCodeAt(0));
  // una foto nunca cambia: el navegador la guarda y no vuelve a preguntar
  return new Response(bytes, { headers: { 'content-type': cuerpo.mime as string, 'cache-control': 'private, max-age=604800, immutable', 'x-content-type-options': 'nosniff' } });
});

export const onRequestPost: Manejador = contexto => atender(async () => {
  mismoOrigen(contexto.request);
  const t = await tecnico(contexto);
  const cuerpo = await leerCuerpo(contexto.request, MAX_FOTO) as { data?: unknown };
  if (typeof cuerpo?.data !== 'string' || cuerpo.data.length > MAX_FOTO) return error(400, 'La foto debe pesar menos de 750 KB.');
  if (!/^data:image\/(?:jpeg|png|webp);base64,[A-Za-z0-9+/]+={0,2}$/.test(cuerpo.data)) return error(400, 'Usa una foto JPG, PNG o WebP.');
  const { id } = await servidor<{ id: string }>(contexto.env, 'practica/fotos', { data: cuerpo.data }, fetch, t);
  return json({ id, uri: `/api/topologia/foto?id=${encodeURIComponent(id)}` });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
