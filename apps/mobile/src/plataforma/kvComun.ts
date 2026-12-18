// Partes de kv que son iguales en web y en la app nativa.
// Van aparte porque, en Android, "./kv" desde kv.native.ts se resuelve a kv.native.ts
// mismo (Metro prefiere .native.ts) y lo reexportado quedaba undefined.

export interface Kv {
  leer(clave: string): Promise<string | null>;
  guardar(clave: string, valor: string): Promise<void>;
  borrar(clave: string): Promise<void>;
  claves(): Promise<string[]>;
}

/** true dentro de la app nativa; false en web y en las pruebas de Node. */
export const esNativo = process.env.EXPO_OS === "android" || process.env.EXPO_OS === "ios";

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
