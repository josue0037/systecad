/**
 * Mis nodos: topologías de nodos reales que se guardan en el navegador del
 * técnico (IndexedDB) y no se pierden al cerrar la pestaña, a diferencia de
 * Práctica, que vive en sessionStorage. Cada nodo guarda el mismo texto que
 * Exportar, así que abrirlo pasa por la misma revisión que un archivo.
 *
 * Este módulo no depende del lienzo para poder probarlo en node.
 */

export interface ResumenNodo {
  id: string;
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

// ---------- Estado de nube ----------

/** Estados posibles de sincronización de un nodo con la nube R2. */
export type EstadoSync =
  | "pendiente"
  | "subiendo"
  | "en-nube"
  | "conflicto"
  | "error"
  | "borrado-remoto"
  | "solo-lectura";

/** Estado de nube de un nodo: qué versión está en R2 y si hay algo pendiente. */
export interface EstadoNube {
  id: string;
  /** SHA-256 del correo del técnico que «dueño» del nodo en la nube (U1). */
  carpeta: string;
  /** Etag de R2; null = nunca subido. */
  version: string | null;
  /** ISO cuando se confirmó la subida; null = nunca. */
  subido: string | null;
  /** `actualizado` de la copia que se subió; si cambió durante el PUT, sigue pendiente (U2). */
  subidoDe: string | null;
  /** true si hay un cambio local por subir. */
  pendiente: boolean;
  estado: EstadoSync;
  /** Cuántos reintentos consecutivos fallaron; vuelve a 0 con cualquier ok. */
  intentos: number;
  /** Último mensaje de error, si aplica. */
  ultimoError: string | null;
}

export interface AlmacenEstadoNube {
  leer(id: string): Promise<EstadoNube | null>;
  guardar(estado: EstadoNube): Promise<void>;
  borrar(id: string): Promise<void>;
  /** Nodos pendientes de subir, filtrados por carpeta (U1). */
  pendientes(carpeta: string): Promise<EstadoNube[]>;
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
export function armarNodo(id: string, datos: string, ahora: Date, previo?: Pick<ResumenNodo, "creado"> | null): NodoGuardado {
  const fecha = ahora.toISOString();
  return { id, ...resumirDatos(datos), creado: previo?.creado ?? fecha, actualizado: fecha, datos };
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

/** EstadoNube inicial para un nodo nuevo. */
export function estadoNubeInicial(id: string, carpeta: string): EstadoNube {
  return { id, carpeta, version: null, subido: null, subidoDe: null, pendiente: false, estado: "pendiente", intentos: 0, ultimoError: null };
}

/** Para pruebas y para navegadores sin IndexedDB no se usa: ahí no hay dónde guardar. */
export function almacenMemoria(): { nodos: AlmacenNodos; nube: AlmacenEstadoNube } {
  const nodos = new Map<string, NodoGuardado>();
  const nube = new Map<string, EstadoNube>();
  return {
    nodos: {
      listar: async () => ordenarNodos([...nodos.values()].map(sinDatos)),
      leer: async (id) => nodos.get(id) ?? null,
      guardar: async (nodo) => { nodos.set(nodo.id, { ...nodo }); },
      borrar: async (id) => { nodos.delete(id); },
    },
    nube: {
      leer: async (id) => nube.get(id) ?? null,
      guardar: async (estado) => { nube.set(estado.id, { ...estado }); },
      borrar: async (id) => { nube.delete(id); },
      pendientes: async (carpeta) =>
        [...nube.values()].filter(e => e.carpeta === carpeta && e.pendiente),
    },
  };
}

const BASE = "systecad-campo";
const TABLA = "nodos";
const TABLA_NUBE = "nube";
const VERSION = 2;

function pedir<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolver, fallar) => {
    req.onsuccess = () => resolver(req.result);
    req.onerror = () => fallar(req.error);
  });
}

/** Espera a que una transacción termina de verdad, no a que se encolen sus peticiones. */
function esperarTransaccion(tx: IDBTransaction): Promise<void> {
  return new Promise((resolver, fallar) => {
    tx.oncomplete = () => resolver();
    tx.onerror = () => fallar(tx.error ?? new Error("No se pudo completar la transacción."));
    tx.onabort = () => fallar(tx.error ?? new Error("Se abortó la transacción."));
  });
}

/** IndexedDB del navegador v2 (nodos + nube); null si no existe o lo bloquea el modo privado. */
export function almacenIndexedDB(): { nodos: AlmacenNodos; nube: AlmacenEstadoNube } | null {
  let fabrica: IDBFactory | undefined;
  try { fabrica = typeof indexedDB === "undefined" ? undefined : indexedDB; } catch { fabrica = undefined; }
  if (!fabrica) return null;
  let abierta: Promise<IDBDatabase> | null = null;
  const base = () => {
    if (!abierta) {
      abierta = new Promise((resolver, fallar) => {
        const req = fabrica!.open(BASE, VERSION);
        req.onupgradeneeded = () => {
          const db = req.result;
          if (!db.objectStoreNames.contains(TABLA)) db.createObjectStore(TABLA, { keyPath: "id" });
          if (!db.objectStoreNames.contains(TABLA_NUBE)) db.createObjectStore(TABLA_NUBE, { keyPath: "id" });
        };
        req.onsuccess = () => resolver(req.result);
        req.onerror = () => { abierta = null; fallar(req.error); };
      });
    }
    return abierta;
  };
  const transaccion = async (modo: IDBTransactionMode, ...tablas: string[]) => (await base()).transaction(tablas, modo);
  const tablaNodos = async (modo: IDBTransactionMode) => (await transaccion(modo, TABLA)).objectStore(TABLA);
  const tablaNube = async (modo: IDBTransactionMode) => (await transaccion(modo, TABLA_NUBE)).objectStore(TABLA_NUBE);

  return {
    nodos: {
      listar: async () => ordenarNodos((await pedir((await tablaNodos("readonly")).getAll() as IDBRequest<NodoGuardado[]>)).map(sinDatos)),
      leer: async (id) => (await pedir((await tablaNodos("readonly")).get(id) as IDBRequest<NodoGuardado | undefined>)) ?? null,
      guardar: async (nodo) => { await pedir((await tablaNodos("readwrite")).put(nodo)); },
      borrar: async (id) => {
        // Borra nodo y su estado de nube en una sola transacción (ER regla 4)
        const tx = await transaccion("readwrite", TABLA, TABLA_NUBE);
        tx.objectStore(TABLA).delete(id);
        tx.objectStore(TABLA_NUBE).delete(id);
        await esperarTransaccion(tx);
      },
    },
    nube: {
      leer: async (id) => (await pedir((await tablaNube("readonly")).get(id) as IDBRequest<EstadoNube | undefined>)) ?? null,
      guardar: async (estado) => { await pedir((await tablaNube("readwrite")).put(estado)); },
      borrar: async (id) => { await pedir((await tablaNube("readwrite")).delete(id)); },
      pendientes: async (carpeta) => {
        const todos = await pedir((await tablaNube("readonly")).getAll() as IDBRequest<EstadoNube[]>);
        return todos.filter(e => e.carpeta === carpeta && e.pendiente);
      },
    },
  };
}

/** Pide al navegador que no borre los nodos cuando le falte espacio (en campo no hay respaldo). */
export async function pedirGuardadoPersistente(): Promise<void> {
  try { await navigator.storage?.persist?.(); } catch { /* el navegador decide */ }
}
