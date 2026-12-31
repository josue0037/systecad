// Fotos de los nodos compartidos (/api/topologia/foto?id=…) guardadas en el
// dispositivo para verlas sin internet. En el navegador (teléfono o escritorio)
// basta con pedirlas: el service worker (public/sw.js) guarda cada foto la
// primera vez que pasa por él. La app nativa las baja a archivos
// (fotosLocales.native.ts).

export { fotosDeNodo } from "./fotosComun";

/** true si la foto quedó guardada (o ya lo estaba). */
export async function guardarFotoLocal(ruta: string): Promise<boolean> {
  if (typeof fetch === "undefined") return false;
  try {
    const r = await fetch(ruta, { credentials: "same-origin" });
    await r.arrayBuffer();
    return r.ok;
  } catch { return false; }
}

/** El service worker ya las borra al cerrar sesión (cachés systecad-*). */
export async function borrarFotosLocales(): Promise<void> { /* nada aparte */ }

/**
 * Pide al navegador que no borre lo guardado cuando falte espacio. Chrome y
 * Edge lo conceden solos a un sitio instalado o muy usado; si no, se sigue igual.
 */
export async function pedirAlmacenamientoPersistente(): Promise<boolean> {
  try {
    const s = typeof navigator === "undefined" ? undefined : navigator.storage;
    if (!s?.persist) return false;
    return (await s.persisted?.()) || await s.persist();
  } catch { return false; }
}

/** Espacio usado por el sitio en bytes, si el navegador lo dice. */
export async function espacioUsado(): Promise<number | null> {
  try {
    const e = typeof navigator === "undefined" ? undefined : await navigator.storage?.estimate?.();
    return typeof e?.usage === "number" ? e.usage : null;
  } catch { return null; }
}

/** Solo la app nativa guarda fotos como archivos; en el navegador las sirve el service worker. */
export function archivoLocal(_ruta: string): string | null { return null; }
