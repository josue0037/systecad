// GET/PUT/DELETE /api/nodos/:id — operaciones individuales sobre un nodo en la nube.
import { atender, error, json, leerCuerpo, mismoOrigen, quien } from '../../_lib/http.ts';
import { crearAlmacenNubeR2, carpetaDe } from '../../_lib/almacenNube.ts';
import { validarId, leerNodo } from '../../_lib/nodosEntrada.ts';
import type { Manejador } from '../../_lib/tipos.ts';

interface ParamContexto {
  request: Request;
  env: Record<string, unknown>;
  params: { id: string };
}

function extraerContexto(ctx: unknown): ParamContexto {
  return ctx as ParamContexto;
}

// GET: traer un nodo desde la nube
export const onRequestGet: Manejador = async contextoRaw => atender(async () => {
  const ctx = extraerContexto(contextoRaw);
  const correo = await quien(ctx as any);
  const id = validarId(ctx.params.id);
  const almacen = crearAlmacenNubeR2(ctx.env);
  if (!almacen) return error(503, 'Nube no configurada.');
  const carpeta = await carpetaDe(correo);
  const objeto = await almacen.leer(carpeta, id);
  return json({ datos: objeto.datos, version: objeto.etag, app: objeto.app });
});

// PUT: subir o actualizar un nodo en la nube
export const onRequestPut: Manejador = async contextoRaw => atender(async () => {
  const ctx = extraerContexto(contextoRaw);
  mismoOrigen(ctx.request);
  const correo = await quien(ctx as any);
  const id = validarId(ctx.params.id);
  const cuerpo = await leerCuerpo(ctx.request);
  const entrante = leerNodo(cuerpo);

  // Leer versión esperada del header If-Match o del cuerpo
  const ifMatch = ctx.request.headers.get('if-match');
  const versionEsperada = ifMatch ? ifMatch.replace(/"/g, '') : null;

  // Restaurar?
  const url = new URL(ctx.request.url);
  const restaurar = url.searchParams.get('restaurar') === '1';

  const almacen = crearAlmacenNubeR2(ctx.env);
  if (!almacen) return error(503, 'Nube no configurada.');
  const carpeta = await carpetaDe(correo);
  const nuevoEtag = await almacen.escribir(carpeta, id, entrante, versionEsperada, restaurar);
  return json({ version: nuevoEtag }, 200);
});

// DELETE: borrar un nodo en todos los equipos (papelera 30 días)
export const onRequestDelete: Manejador = async contextoRaw => atender(async () => {
  const ctx = extraerContexto(contextoRaw);
  mismoOrigen(ctx.request);
  const correo = await quien(ctx as any);
  const id = validarId(ctx.params.id);

  // Versión esperada del header If-Match
  const ifMatch = ctx.request.headers.get('if-match');
  const versionEsperada = ifMatch ? ifMatch.replace(/"/g, '') : null;

  const almacen = crearAlmacenNubeR2(ctx.env);
  if (!almacen) return error(503, 'Nube no configurada.');
  const carpeta = await carpetaDe(correo);
  await almacen.mandarAPapelera(carpeta, id, versionEsperada);
  return new Response(null, { status: 204 });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
