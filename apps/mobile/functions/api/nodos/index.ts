// GET /api/nodos — lista los nodos del técnico en la nube.
import { atender, error, json, quien } from '../../_lib/http.ts';
import { crearAlmacenNubeR2, carpetaDe } from '../../_lib/almacenNube.ts';
import type { Manejador } from '../../_lib/tipos.ts';

export const onRequestGet: Manejador = async contexto => atender(async () => {
  const correo = await quien(contexto);
  const almacen = crearAlmacenNubeR2(contexto.env);
  if (!almacen) return json({ nube: false, carpeta: '', nodos: [] });
  const carpeta = await carpetaDe(correo);
  const nodos = await almacen.listar(carpeta);
  return json({ nube: true, carpeta, nodos });
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
