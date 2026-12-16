// Almacén de clave → texto para la app nativa (Android/iOS).
// En web no se usa: ahí siguen localStorage, sessionStorage e IndexedDB.
// La versión nativa está en kv.native.ts (Metro la elige sola).

export interface Kv {
  leer(clave: string): Promise<string | null>;
  guardar(clave: string, valor: string): Promise<void>;
  borrar(clave: string): Promise<void>;
  claves(): Promise<string[]>;
}

/** true dentro de la app nativa; false en web y en las pruebas de Node. */
export const esNativo = process.env.EXPO_OS === "android" || process.env.EXPO_OS === "ios";

/** En web no hay almacén nativo. */
export function kvLocal(): Kv | null {
  return null;
}

/** Almacén en memoria con la misma forma (pruebas). */
export function kvMemoria(): Kv {
  const m = new Map<string, string>();
  return {
    leer: async (c) => m.get(c) ?? null,
    guardar: async (c, v) => { m.set(c, v); },
    borrar: async (c) => { m.delete(c); },
    claves: async () => [...m.keys()],
  };
}
