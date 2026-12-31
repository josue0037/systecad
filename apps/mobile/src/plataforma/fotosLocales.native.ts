// Versión nativa de fotosLocales.ts: cada foto de un nodo compartido se baja a
// un archivo dentro de la app (documentos/fotos-nodos/<id>.img). fuenteImagen
// la usa si existe, así se ve sin internet.
import { Directory, File, Paths } from "expo-file-system";
import { BASE_BETA, tokenApp } from "./sesionApp";

export { fotosDeNodo } from "./fotosComun";

const carpeta = () => new Directory(Paths.document, "fotos-nodos");
const idDe = (ruta: string) => /[?&]id=([A-Za-z0-9-]+)/.exec(ruta)?.[1] ?? null;

/** El archivo local de una foto, si ya se bajó. */
export function archivoLocal(ruta: string): string | null {
  const id = idDe(ruta);
  if (!id) return null;
  try { const f = new File(carpeta(), `${id}.img`); return f.exists ? f.uri : null; } catch { return null; }
}

export async function guardarFotoLocal(ruta: string): Promise<boolean> {
  const id = idDe(ruta);
  if (!id) return false;
  try {
    const dir = carpeta();
    if (!dir.exists) dir.create({ intermediates: true });
    const destino = new File(dir, `${id}.img`);
    if (destino.exists) return true;
    const t = tokenApp();
    // se baja a un temporal y se mueve: una descarga cortada no deja una foto rota
    const temporal = new File(dir, `${id}.parcial`);
    if (temporal.exists) temporal.delete();
    await File.downloadFileAsync(`${BASE_BETA}${ruta}`, temporal, { headers: t ? { authorization: `Bearer ${t}` } : undefined, idempotent: true });
    await temporal.move(destino);
    return true;
  } catch { return false; }
}

export async function borrarFotosLocales(): Promise<void> {
  try { const d = carpeta(); if (d.exists) d.delete(); } catch { /* nada que borrar */ }
}

/** En el teléfono lo guardado no lo borra el sistema. */
export async function pedirAlmacenamientoPersistente(): Promise<boolean> { return true; }

export async function espacioUsado(): Promise<number | null> {
  try { const d = carpeta(); return d.exists ? d.size ?? null : 0; } catch { return null; }
}
