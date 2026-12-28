// Versión nativa de archivo.ts. En Android no hay document ni <input type="file">:
// antes de esto Exportar e Importar no hacían nada en la app.
// Usa expo-file-system, que ya va dentro del APK (lo trae expo), así que este
// cambio llega por actualización sin instalar un APK nuevo.
import { Alert } from "react-native";
import { Directory, File } from "expo-file-system";
import type { Elegido, Guardado } from "./archivo";

export type { Elegido, Guardado } from "./archivo";

const cancelo = (e: unknown) => /cancel/i.test(String((e as { message?: string })?.message ?? e));

/** Pide una carpeta (Descargas, Drive, etc.) y escribe ahí el archivo. */
export async function guardarArchivo(nombre: string, texto: string): Promise<Guardado> {
  let carpeta: Directory;
  try {
    carpeta = await Directory.pickDirectoryAsync();
  } catch (e) {
    return cancelo(e) ? { estado: "cancelado" } : { estado: "error" };
  }
  try {
    // Android agrega " (1)" si ya existe uno con ese nombre; sin la extensión, por si la duplica
    const archivo = carpeta.createFile(nombre.replace(/\.json$/i, ""), "application/json");
    archivo.write(texto);
    return { estado: "guardado", donde: `Se guardó en ${carpeta.name || "la carpeta elegida"}` };
  } catch {
    return { estado: "error" };
  }
}

/** Abre el selector de archivos de Android y devuelve el texto del .json elegido. */
export async function elegirArchivo(maximo: number): Promise<Elegido> {
  let archivo: File;
  try {
    // algunos gestores marcan el .json como text/plain u octet-stream: se acepta cualquiera y se valida el contenido
    const r = await File.pickFileAsync({ mimeTypes: "*/*" });
    if (r.canceled || !r.result) return { estado: "cancelado" };
    archivo = r.result;
  } catch (e) {
    return cancelo(e) ? { estado: "cancelado" } : { estado: "error" };
  }
  try {
    if ((archivo.size ?? 0) > maximo) return { estado: "grande" };
    return { estado: "ok", texto: await archivo.text() };
  } catch {
    return { estado: "error" };
  }
}

/** Pregunta sí/no con el diálogo de Android (window.confirm no existe aquí). */
export function preguntar(mensaje: string, si = "Aceptar"): Promise<boolean> {
  return new Promise(resolver => {
    Alert.alert("Systecad", mensaje, [
      { text: "Cancelar", style: "cancel", onPress: () => resolver(false) },
      { text: si, onPress: () => resolver(true) },
    ], { cancelable: true, onDismiss: () => resolver(false) });
  });
}
