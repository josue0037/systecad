// Nodos compartidos: la versión oficial de cada nodo, guardada en el servidor
// propio. Esta función revisa la sesión, pregunta a la hoja nombre y permiso
// de validador, y reenvía al servidor con la clave. El servidor decide quién
// ve qué; aquí solo se deja pasar lo que tiene forma de ruta conocida.
import { EntradaInvalida } from '../../_lib/entrada.ts';
import { hoja } from '../../_lib/hoja.ts';
import { AccesoDenegado, atender, error, json, leerCuerpo, mismoOrigen, quien } from '../../_lib/http.ts';
import { pedirServidor, usaServidor, type TecnicoVerificado } from '../../_lib/servidor.ts';
import type { Contexto, Manejador } from '../../_lib/tipos.ts';

/** Un nodo exportado pesa de 20 a 200 KB; el servidor acepta hasta 1.5 MB. */
const MAXIMO_NODO = 1_600_000;
/** Un aviso lleva hasta 4 fotos de ~560 KB en base64 (~750 000 caracteres cada una). */
const MAXIMO_AVISO = 3_300_000;
/** Una propuesta lleva el nodo editado (hasta 1.5 MB) y sus fotos. */
const MAXIMO_PROPUESTA = 4_900_000;
const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function partes(c: Contexto): string[] {
  const r = c.params?.ruta;
  return (Array.isArray(r) ? r : r ? [r] : []).filter(Boolean);
}

/**
 * GET: [] lista · [id] versión actual · [id, versiones] historial · [id, versiones, n] una versión
 * · [id, avisos] reportes y observaciones abiertos · [fotos, id] una foto
 * · [id, propuestas] propuestas de cambio · [id, propuestas, p] una, con sus datos.
 */
function rutaLectura(p: string[]): string | null {
  if (p.length === 0) return 'nodos';
  if (p.length === 2 && p[0] === 'fotos' && ID.test(p[1])) return `fotos/${p[1]}`;
  if (!ID.test(p[0])) return null;
  if (p.length === 1) return `nodos/${p[0]}`;
  if (p.length === 2 && (p[1] === 'avisos' || p[1] === 'propuestas')) return `nodos/${p[0]}/${p[1]}`;
  if (p.length === 3 && p[1] === 'propuestas' && ID.test(p[2])) return `nodos/${p[0]}/propuestas/${p[2]}`;
  if (p[1] !== 'versiones') return null;
  if (p.length === 2) return `nodos/${p[0]}/versiones`;
  if (p.length === 3 && /^\d{1,6}$/.test(p[2])) return `nodos/${p[0]}/versiones/${p[2]}`;
  return null;
}

/**
 * POST: [] compartir un nodo (versión 1) · [id, acceso] quién lo ve · [id, avisos] reportar u observar
 * · [id, avisos, aviso, descartar] quitarlo (su autor o un validador)
 * · [id, propuestas] mandar un cambio · [id, propuestas, p, aprobar|rechazar|retirar] revisarlo
 * · [id, publicar] cambio directo de un validador · [id, versiones, n, restaurar] volver a una versión
 * · [id, archivar|recuperar] ocultar un nodo (repetido) o traerlo de vuelta.
 */
function rutaEscritura(p: string[]): string | null {
  if (p.length === 0) return 'nodos';
  if (!ID.test(p[0])) return null;
  if (p.length === 2 && (p[1] === 'acceso' || p[1] === 'avisos' || p[1] === 'propuestas' || p[1] === 'publicar' || p[1] === 'archivar' || p[1] === 'recuperar')) return `nodos/${p[0]}/${p[1]}`;
  if (p.length === 4 && p[1] === 'versiones' && /^\d{1,6}$/.test(p[2]) && p[3] === 'restaurar') return `nodos/${p[0]}/versiones/${p[2]}/restaurar`;
  if (p.length === 4 && p[1] === 'propuestas' && ID.test(p[2]) && ['aprobar', 'rechazar', 'retirar'].includes(p[3])) return `nodos/${p[0]}/propuestas/${p[2]}/${p[3]}`;
  if (p.length === 4 && p[1] === 'avisos' && ID.test(p[2]) && p[3] === 'descartar') return `nodos/${p[0]}/avisos/${p[2]}/descartar`;
  return null;
}

async function tecnico(c: Contexto): Promise<TecnicoVerificado> {
  const correo = await quien(c);
  const r = await hoja<{ registrado?: unknown; nombre?: unknown; validador?: unknown }>(c.env, 'estado', { correo });
  if (r.registrado !== true) throw new AccesoDenegado('ya no está en Tecnicos');
  return { correo, nombre: typeof r.nombre === 'string' && r.nombre ? r.nombre.slice(0, 120) : correo, validador: r.validador === true };
}

/** Lo que el servidor dice (un nodo, un "no tienes acceso") llega tal cual; sus fallas, como código. */
function responder(status: number, cuerpo: Record<string, unknown>) {
  if ([200, 400, 403, 404].includes(status)) {
    if (status !== 200) return error(status, typeof cuerpo.error === 'string' ? cuerpo.error : 'No se pudo completar.');
    const { ok: _ok, ...resto } = cuerpo;
    return json(resto);
  }
  return error(502, `No se pudo completar (código S1). Intenta más tarde.`);
}

const sinServidor = () => error(503, 'Los nodos compartidos todavía no están disponibles.');

export const onRequestGet: Manejador = contexto => atender(async () => {
  if (!usaServidor(contexto.env)) return sinServidor();
  const ruta = rutaLectura(partes(contexto));
  if (!ruta) return error(404, 'No existe esa ruta.');
  const t = await tecnico(contexto);
  const { status, cuerpo } = await pedirServidor(contexto.env, ruta, { tecnico: t });
  const respuesta = responder(status, cuerpo);
  // una foto nunca cambia: el navegador la guarda y no vuelve a preguntar
  if (ruta.startsWith('fotos/') && status === 200) respuesta.headers.set('Cache-Control', 'private, max-age=604800, immutable');
  return respuesta;
});

export const onRequestPost: Manejador = contexto => atender(async () => {
  if (!usaServidor(contexto.env)) return sinServidor();
  mismoOrigen(contexto.request);
  const ruta = rutaEscritura(partes(contexto));
  if (!ruta) return error(404, 'No existe esa ruta.');
  const t = await tecnico(contexto);
  const maximo = ruta.endsWith('/avisos') ? MAXIMO_AVISO : ruta.endsWith('/propuestas') ? MAXIMO_PROPUESTA : MAXIMO_NODO;
  const sinCuerpo = /\/(descartar|aprobar|retirar)$/.test(ruta);
  const cuerpo = sinCuerpo ? {} : await leerCuerpo(contexto.request, maximo);
  if (!cuerpo || typeof cuerpo !== 'object' || Array.isArray(cuerpo)) throw new EntradaInvalida('cuerpo no válido');
  const { status, cuerpo: respuesta } = await pedirServidor(contexto.env, ruta, { datos: cuerpo, tecnico: t });
  return responder(status, respuesta);
});

export const onRequest: Manejador = async () => error(405, 'Método no permitido');
