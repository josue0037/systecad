// Guardar y abrir archivos .json (exportar e importar el lienzo y los nodos).
// En web: descarga con un enlace y elige con <input type="file">.
// La app nativa usa archivo.native.ts (selector de archivos de Android).

/** Resultado de guardar: "guardado" con el texto para el aviso, o por qué no. */
export type Guardado = { estado: "guardado"; donde: string } | { estado: "cancelado" } | { estado: "error" };
/** Resultado de elegir: el texto del archivo, o por qué no se pudo. */
export type Elegido = { estado: "ok"; texto: string } | { estado: "cancelado" } | { estado: "grande" } | { estado: "error" };

/** Descarga un texto como archivo .json. */
export async function guardarArchivo(nombre: string, texto: string): Promise<Guardado> {
  try {
    const url = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return { estado: "guardado", donde: "Se descargó" };
  } catch {
    return { estado: "error" };
  }
}

/** Abre el selector de archivos y devuelve el texto del .json elegido. */
export function elegirArchivo(maximo: number): Promise<Elegido> {
  return new Promise(resolver => {
    try {
      const entrada = document.createElement("input");
      entrada.type = "file";
      entrada.accept = ".json,application/json";
      entrada.onchange = async () => {
        const elegido = entrada.files?.[0];
        if (!elegido) { resolver({ estado: "cancelado" }); return; }
        if (elegido.size > maximo) { resolver({ estado: "grande" }); return; }
        try { resolver({ estado: "ok", texto: await elegido.text() }); } catch { resolver({ estado: "error" }); }
      };
      entrada.click();
    } catch {
      resolver({ estado: "error" });
    }
  });
}

/** Pregunta sí/no. En web es window.confirm. */
export async function preguntar(mensaje: string, _si = "Aceptar"): Promise<boolean> {
  const g = globalThis as unknown as { confirm?: (m: string) => boolean };
  return typeof g.confirm === "function" ? g.confirm(mensaje) : true;
}
