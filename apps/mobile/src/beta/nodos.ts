/**
 * Mis nodos: topologías de nodos reales que se guardan en el navegador del
 * técnico (IndexedDB) y no se pierden al cerrar la pestaña, a diferencia de
 * Práctica, que vive en sessionStorage. Cada nodo guarda el mismo texto que
 * Exportar, así que abrirlo pasa por la misma revisión que un archivo.
 *
 * Este módulo no depende del lienzo para poder probarlo en node.
 */

import type { Kv } from "../plataforma/kv";

/** Este nodo es una copia de un nodo compartido para proponer un cambio. */
export interface PropuestaLocal {
  /** Id del nodo compartido y versión de la que se copió. */
  nodoId: string;
  base: number;
  nombre: string;
  /** La última vez que se mandó a revisión. enCola: se hizo sin internet y espera para mandarse (id vacío). */
  enviada?: { id: string; fecha: string; enCola?: boolean };
}

export interface ResumenNodo {
  id: string;
  propuesta?: PropuestaLocal;
  nombre: string;
  /** ISO */
  creado: string;
  /** ISO */
  actualizado: string;
  equipos: number;
  conexiones: number;
}

export interface NodoGuardado extends ResumenNodo {
  /** La topología tal como se exporta (JSON). */
  datos: string;
}

export interface AlmacenNodos {
  listar(): Promise<ResumenNodo[]>;
  leer(id: string): Promise<NodoGuardado | null>;
  guardar(nodo: NodoGuardado): Promise<void>;
  borrar(id: string): Promise<void>;
}

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const cuenta = (v: unknown) => (esObjeto(v) ? Object.keys(v).length : 0);

/** Nombre y tamaño de una topología exportada, para la lista. */
export function resumirDatos(texto: string): { nombre: string; equipos: number; conexiones: number } {
  try {
    const crudo = JSON.parse(texto) as unknown;
    const d = esObjeto(crudo) && esObjeto(crudo.datos) ? crudo.datos : {};
    const nombre = esObjeto(d.diagram) && typeof d.diagram.name === "string" ? d.diagram.name.trim() : "";
    return { nombre: nombre || "Nodo sin nombre", equipos: cuenta(d.devices), conexiones: cuenta(d.connections) };
  } catch {
    return { nombre: "Nodo sin nombre", equipos: 0, conexiones: 0 };
  }
}

/** Arma lo que se guarda; si ya existía, conserva su fecha de creación. */
export function armarNodo(id: string, datos: string, ahora: Date, previo?: Pick<ResumenNodo, "creado" | "propuesta"> | null): NodoGuardado {
  const fecha = ahora.toISOString();
  return { id, ...resumirDatos(datos), creado: previo?.creado ?? fecha, actualizado: fecha, datos, ...(previo?.propuesta ? { propuesta: previo.propuesta } : {}) };
}

/** Cambia el nombre del diagrama dentro de lo guardado (el nombre del nodo es el del diagrama). */
export function renombrarDatos(datos: string, nombre: string): string {
  const crudo = JSON.parse(datos) as { datos?: { diagram?: Record<string, unknown> } };
  if (!crudo.datos) crudo.datos = {};
  crudo.datos.diagram = { id: "diagrama", operativeStatus: "operativo", ...(crudo.datos.diagram ?? {}), name: nombre };
  return JSON.stringify(crudo);
}

/** "Torre" ya existe → "Torre (2)", para no tener dos nodos con el mismo nombre en la lista. */
export function nombreSinRepetir(base: string, existentes: string[]): string {
  const limpio = base.trim() || "Nodo nuevo";
  const usados = new Set(existentes.map((n) => n.trim().toLowerCase()));
  if (!usados.has(limpio.toLowerCase())) return limpio;
  for (let n = 2; ; n++) if (!usados.has(`${limpio} (${n})`.toLowerCase())) return `${limpio} (${n})`;
}

/** El más reciente arriba. */
export const ordenarNodos = <T extends ResumenNodo>(lista: T[]): T[] =>
  [...lista].sort((a, b) => b.actualizado.localeCompare(a.actualizado));

export const nuevoIdNodo = () => `nodo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** systecad-torre-totolmajac-2026-10-27.json */
export function nombreArchivo(nombre: string, hoy = new Date()): string {
  const base = nombre.normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "topologia";
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  return `systecad-${base}-${fecha}.json`;
}

const sinDatos = ({ datos: _datos, ...resumen }: NodoGuardado): ResumenNodo => resumen;

/** Para pruebas y para navegadores sin IndexedDB no se usa: ahí no hay dónde guardar. */
export function almacenMemoria(): AlmacenNodos {
  const nodos = new Map<string, NodoGuardado>();
  return {
    listar: async () => ordenarNodos([...nodos.values()].map(sinDatos)),
    leer: async (id) => nodos.get(id) ?? null,
    guardar: async (nodo) => { nodos.set(nodo.id, { ...nodo }); },
    borrar: async (id) => { nodos.delete(id); },
  };
}

/** Nodos en un almacén clave → texto (app nativa: SQLite). Cada nodo va en su propia clave. */
export function almacenKv(kv: Kv): AlmacenNodos {
  const PREFIJO = "nodo:";
  const leer = async (id: string) => {
    const t = await kv.leer(PREFIJO + id);
    return t ? JSON.parse(t) as NodoGuardado : null;
  };
  return {
    listar: async () => {
      const ids = (await kv.claves()).filter(c => c.startsWith(PREFIJO)).map(c => c.slice(PREFIJO.length));
      const nodos = await Promise.all(ids.map(leer));
      return ordenarNodos(nodos.filter((n): n is NodoGuardado => !!n).map(sinDatos));
    },
    leer,
    guardar: async (nodo) => { await kv.guardar(PREFIJO + nodo.id, JSON.stringify(nodo)); },
    borrar: async (id) => { await kv.borrar(PREFIJO + id); },
  };
}

const BASE = "systecad-campo";
const TABLA = "nodos";

function pedir<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolver, fallar) => {
    req.onsuccess = () => resolver(req.result);
    req.onerror = () => fallar(req.error);
  });
}

/** IndexedDB del navegador; null si no existe (o la bloquea el modo privado). */
export function almacenIndexedDB(): AlmacenNodos | null {
  let fabrica: IDBFactory | undefined;
  try { fabrica = typeof indexedDB === "undefined" ? undefined : indexedDB; } catch { fabrica = undefined; }
  if (!fabrica) return null;
  let abierta: Promise<IDBDatabase> | null = null;
  const base = () => {
    if (!abierta) {
      abierta = new Promise((resolver, fallar) => {
        const req = fabrica!.open(BASE, 1);
        req.onupgradeneeded = () => { if (!req.result.objectStoreNames.contains(TABLA)) req.result.createObjectStore(TABLA, { keyPath: "id" }); };
        req.onsuccess = () => resolver(req.result);
        req.onerror = () => { abierta = null; fallar(req.error); };
      });
    }
    return abierta;
  };
  const tabla = async (modo: IDBTransactionMode) => (await base()).transaction(TABLA, modo).objectStore(TABLA);
  return {
    listar: async () => ordenarNodos((await pedir((await tabla("readonly")).getAll() as IDBRequest<NodoGuardado[]>)).map(sinDatos)),
    leer: async (id) => (await pedir((await tabla("readonly")).get(id) as IDBRequest<NodoGuardado | undefined>)) ?? null,
    guardar: async (nodo) => { await pedir((await tabla("readwrite")).put(nodo)); },
    borrar: async (id) => { await pedir((await tabla("readwrite")).delete(id)); },
  };
}

/** Pide al navegador que no borre los nodos cuando le falte espacio (en campo no hay respaldo). */
export async function pedirGuardadoPersistente(): Promise<void> {
  try { await navigator.storage?.persist?.(); } catch { /* el navegador decide */ }
}
