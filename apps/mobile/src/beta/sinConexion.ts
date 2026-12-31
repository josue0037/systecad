// Trabajo sin internet (torres sin señal):
// - la app se guarda con un service worker (public/sw.js);
// - lo último que se leyó de los nodos compartidos queda en IndexedDB y se
//   muestra cuando no hay red ("copia guardada");
// - los reportes y solicitudes de cambio hechos sin red esperan en una cola y
//   se mandan al volver la conexión (ver cola.ts para qué pasa si el nodo cambió).
import { useEffect, useState } from "react";
import type { EnvioPendiente } from "./cola";
import { kvLocal } from "../plataforma/kv";
import { borrarFotosLocales } from "../plataforma/fotosLocales";

// En la app nativa no hay IndexedDB: copias y cola van al almacén de SQLite (kvLocal),
// con un prefijo por tabla.
const P_COPIA = "copia:", P_COLA = "cola:";

const BASE = "systecad-sin-conexion";
const RESPUESTAS = "respuestas";
const COLA = "cola";

let abierta: Promise<IDBDatabase> | null = null;
function base(): Promise<IDBDatabase> | null {
  let fabrica: IDBFactory | undefined;
  try { fabrica = typeof indexedDB === "undefined" ? undefined : indexedDB; } catch { fabrica = undefined; }
  if (!fabrica) return null;
  if (!abierta) {
    abierta = new Promise((resolver, fallar) => {
      const req = fabrica!.open(BASE, 1);
      req.onupgradeneeded = () => {
        const db = req.result;
        if (!db.objectStoreNames.contains(RESPUESTAS)) db.createObjectStore(RESPUESTAS, { keyPath: "ruta" });
        if (!db.objectStoreNames.contains(COLA)) db.createObjectStore(COLA, { keyPath: "id" });
      };
      req.onsuccess = () => resolver(req.result);
      req.onerror = () => { abierta = null; fallar(req.error); };
    });
  }
  return abierta;
}

function pedir<T>(req: IDBRequest<T>): Promise<T> {
  return new Promise((resolver, fallar) => { req.onsuccess = () => resolver(req.result); req.onerror = () => fallar(req.error); });
}

async function tabla(nombre: string, modo: IDBTransactionMode): Promise<IDBObjectStore | null> {
  const b = base();
  if (!b) return null;
  try { return (await b).transaction(nombre, modo).objectStore(nombre); } catch { return null; }
}

// ── Copias de lo leído ──

interface Copia { ruta: string; datos: unknown; fecha: string }

export async function guardarCopia(ruta: string, datos: unknown): Promise<void> {
  const kv = kvLocal();
  if (kv) { try { await kv.guardar(P_COPIA + ruta, JSON.stringify({ ruta, datos, fecha: new Date().toISOString() } satisfies Copia)); } catch { /* sin espacio */ } return; }
  try { const t = await tabla(RESPUESTAS, "readwrite"); if (t) await pedir(t.put({ ruta, datos, fecha: new Date().toISOString() } satisfies Copia)); }
  catch { /* sin espacio: se queda sin copia */ }
}

export async function leerCopia<T>(ruta: string): Promise<{ datos: T; fecha: string } | null> {
  const kv = kvLocal();
  if (kv) {
    try { const t = await kv.leer(P_COPIA + ruta); const c = t ? JSON.parse(t) as Copia : null; return c ? { datos: c.datos as T, fecha: c.fecha } : null; }
    catch { return null; }
  }
  try {
    const t = await tabla(RESPUESTAS, "readonly");
    const c = t ? await pedir(t.get(ruta) as IDBRequest<Copia | undefined>) : undefined;
    return c ? { datos: c.datos as T, fecha: c.fecha } : null;
  } catch { return null; }
}

// ── Cola de envíos ──

const oyentesCola = new Set<() => void>();
const avisarCola = () => oyentesCola.forEach(f => f());

export async function listarCola(): Promise<EnvioPendiente[]> {
  try {
    const kv = kvLocal();
    let lista: EnvioPendiente[];
    if (kv) {
      const claves = (await kv.claves()).filter(c => c.startsWith(P_COLA));
      lista = (await Promise.all(claves.map(c => kv.leer(c)))).filter((t): t is string => !!t).map(t => JSON.parse(t) as EnvioPendiente);
    } else {
      const t = await tabla(COLA, "readonly");
      lista = t ? await pedir(t.getAll() as IDBRequest<EnvioPendiente[]>) : [];
    }
    return lista.sort((a, b) => a.creado.localeCompare(b.creado));
  } catch { return []; }
}

export async function guardarEnCola(envio: EnvioPendiente): Promise<boolean> {
  try {
    const kv = kvLocal();
    if (kv) { await kv.guardar(P_COLA + envio.id, JSON.stringify(envio)); avisarCola(); return true; }
    const t = await tabla(COLA, "readwrite");
    if (!t) return false;
    await pedir(t.put(envio));
    avisarCola();
    return true;
  } catch { return false; }
}

export async function quitarDeCola(id: string): Promise<void> {
  try {
    const kv = kvLocal();
    if (kv) await kv.borrar(P_COLA + id);
    else { const t = await tabla(COLA, "readwrite"); if (t) await pedir(t.delete(id)); }
  } catch { /* se intenta otra vez después */ }
  avisarCola();
}

/** La cola en vivo, para el indicador y el panel de pendientes. */
export function useCola(): EnvioPendiente[] {
  const [cola, setCola] = useState<EnvioPendiente[]>([]);
  useEffect(() => {
    let vivo = true;
    const leer = () => { void listarCola().then(l => { if (vivo) setCola(l); }); };
    leer();
    oyentesCola.add(leer);
    return () => { vivo = false; oyentesCola.delete(leer); };
  }, []);
  return cola;
}

// ── Conexión ──

export const hayRed = () => typeof navigator === "undefined" || navigator.onLine !== false;

/** true con internet. El navegador avisa al perder o recuperar la red. */
export function useConexion(): boolean {
  const [enLinea, setEnLinea] = useState(hayRed);
  useEffect(() => {
    if (typeof window === "undefined") return;
    const si = () => setEnLinea(true), no = () => setEnLinea(false);
    window.addEventListener?.("online", si);
    window.addEventListener?.("offline", no);
    return () => { window.removeEventListener?.("online", si); window.removeEventListener?.("offline", no); };
  }, []);
  return enLinea;
}

// ── Service worker ──

/** Guarda la app para abrirla sin internet. En desarrollo (expo start) no hay sw.js y no se registra. */
export function registrarCopiaApp(): void {
  if (typeof navigator === "undefined" || !("serviceWorker" in navigator) || typeof location === "undefined") return;
  if (location.hostname === "localhost" && location.port === "8081") return;
  navigator.serviceWorker.register("/sw.js", { scope: "/" }).catch(() => { /* sin copia: la app sigue igual con internet */ });
}

/**
 * Al cerrar sesión se borra todo lo guardado para usar sin internet: la app,
 * las fotos, las copias de los nodos y lo que esperaba envío. Así una sesión
 * cerrada no deja nada visible en el dispositivo.
 */
export async function borrarTodoSinConexion(): Promise<void> {
  await borrarFotosLocales();
  try {
    const regs = await navigator.serviceWorker?.getRegistrations?.() ?? [];
    await Promise.all(regs.map(r => r.unregister()));
  } catch { /* sin service worker */ }
  try {
    if (typeof caches !== "undefined") for (const n of await caches.keys()) if (n.startsWith("systecad-")) await caches.delete(n);
  } catch { /* sin caché */ }
  try {
    const kv = kvLocal();
    if (kv) for (const c of await kv.claves()) if (c.startsWith(P_COPIA) || c.startsWith(P_COLA)) await kv.borrar(c);
  } catch { /* nada que borrar */ }
  try {
    if (abierta) (await abierta).close();
    abierta = null;
    if (typeof indexedDB !== "undefined") await new Promise<void>(r => { const req = indexedDB.deleteDatabase(BASE); req.onsuccess = req.onerror = req.onblocked = () => r(); });
  } catch { /* nada que borrar */ }
}
