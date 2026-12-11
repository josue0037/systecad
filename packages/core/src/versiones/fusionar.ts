import { compararNodos, type NombresComparacion, type PiezaNodo } from './comparar';

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);

function leer(v: unknown): Record<string, unknown> {
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = {}; } }
  return esObjeto(v) ? v : {};
}

/** JSON con las llaves ordenadas: dos registros iguales dan el mismo texto aunque cambie el orden. */
function estable(v: unknown): string {
  if (Array.isArray(v)) return `[${v.map(estable).join(',')}]`;
  if (esObjeto(v)) return `{${Object.keys(v).sort().filter(k => v[k] !== undefined).map(k => `${JSON.stringify(k)}:${estable(v[k])}`).join(',')}}`;
  return v === undefined ? 'undefined' : JSON.stringify(v);
}
const igual = (a: unknown, b: unknown) => estable(a) === estable(b);

const COLECCIONES: [string, PiezaNodo][] = [['buildings', 'edificio'], ['containers', 'contenedor'], ['devices', 'equipo'], ['connections', 'cable']];

export interface FusionNodo {
  /** El nodo resultante, con el mismo formato que exporta Archivo. */
  nodo: Record<string, unknown>;
  /** Piezas que cambiaron tanto en la propuesta como en la versión actual ("equipo Switch CRS326"). */
  conflictos: string[];
}

/**
 * Aplica a la versión actual lo que la propuesta cambió respecto a su base
 * (fusión de tres vías por pieza). Si una pieza cambió en las dos, es
 * conflicto y se deja la de la versión actual.
 */
export function fusionarNodos(baseCrudo: unknown, propuestaCrudo: unknown, actualCrudo: unknown, legibles: NombresComparacion = {}): FusionNodo {
  const [base, propuesta, actual] = [leer(baseCrudo), leer(propuestaCrudo), leer(actualCrudo)];
  const datos = (n: Record<string, unknown>) => (esObjeto(n.datos) ? n.datos : {});
  const [B, P, A] = [datos(base), datos(propuesta), datos(actual)];
  const nombres = new Map(compararNodos(base, propuesta, legibles).cambios.map(c => [`${c.pieza}:${c.id}`, c.nombre]));
  const conflictos: string[] = [];
  const resultado: Record<string, unknown> = { ...A };

  /** Una pieza o un campo: quién la cambió decide. undefined = no existe (quitada). */
  const elegir = (b: unknown, p: unknown, a: unknown, nombre: () => string): unknown => {
    if (igual(p, b)) return a;
    if (igual(a, b) || igual(a, p)) return p;
    conflictos.push(nombre());
    return a;
  };

  for (const [clave, pieza] of COLECCIONES) {
    const [cb, cp, ca] = [B[clave], P[clave], A[clave]].map(x => (esObjeto(x) ? x : {}));
    const salida: Record<string, unknown> = {};
    for (const id of new Set([...Object.keys(ca), ...Object.keys(cp), ...Object.keys(cb)])) {
      const v = elegir(cb[id], cp[id], ca[id], () => `${pieza} ${nombres.get(`${pieza}:${id}`) ?? id}`);
      if (v !== undefined) salida[id] = v;
    }
    resultado[clave] = salida;
  }

  const [db, dp, da] = [B.diagram, P.diagram, A.diagram].map(x => (esObjeto(x) ? x : {}));
  const diagrama: Record<string, unknown> = {};
  for (const campo of new Set([...Object.keys(da), ...Object.keys(dp), ...Object.keys(db)])) {
    const v = elegir(db[campo], dp[campo], da[campo], () => `diagrama (${campo})`);
    if (v !== undefined) diagrama[campo] = v;
  }
  resultado.diagram = diagrama;

  // listas del catálogo (tipos de cable, protocolos…): las de la versión actual y lo nuevo de la propuesta
  const [la, lp] = [actual.listas, propuesta.listas].map(x => (esObjeto(x) ? x : {}));
  const listas: Record<string, unknown> = { ...la };
  for (const [k, lista] of Object.entries(lp)) {
    if (!Array.isArray(lista)) continue;
    const previa = Array.isArray(la[k]) ? (la[k] as unknown[]) : [];
    const ids = new Set(previa.map(e => (esObjeto(e) ? e.id : undefined)));
    listas[k] = [...previa, ...lista.filter(e => esObjeto(e) && !ids.has(e.id))];
  }

  return { nodo: { ...actual, datos: resultado, ...(Object.keys(listas).length ? { listas } : {}) }, conflictos };
}
