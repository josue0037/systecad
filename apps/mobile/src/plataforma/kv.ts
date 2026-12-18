// Almacén de clave → texto para la app nativa (Android/iOS).
// En web no se usa: ahí siguen localStorage, sessionStorage e IndexedDB.
// La versión nativa está en kv.native.ts (Metro la elige sola).
import type { Kv } from "./kvComun";

export { esNativo, kvMemoria, type Kv } from "./kvComun";

/** En web no hay almacén nativo. */
export function kvLocal(): Kv | null {
  return null;
}
