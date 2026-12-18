// Versión nativa de kv.ts: guarda en SQLite dentro del teléfono, así los nodos,
// las copias para trabajar sin internet y la cola de envíos sobreviven al
// cerrar la app o reiniciar el teléfono.
import { SQLiteStorage } from "expo-sqlite/kv-store";
import type { Kv } from "./kvComun";

export { esNativo, kvMemoria, type Kv } from "./kvComun";

let unico: Kv | null = null;

export function kvLocal(): Kv | null {
  if (!unico) {
    const s = new SQLiteStorage("systecad-campo.db");
    unico = {
      leer: (c) => s.getItemAsync(c),
      guardar: (c, v) => s.setItemAsync(c, v),
      borrar: async (c) => { await s.removeItemAsync(c); },
      claves: () => s.getAllKeysAsync(),
    };
  }
  return unico;
}
