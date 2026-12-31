// Descarga de los nodos compartidos al dispositivo: tipos y el texto que ve el
// técnico. La descarga en sí está en pendientes.ts (guardarCopiasCompartidos).

/** Cómo va la descarga de los nodos compartidos al dispositivo. */
export interface AvanceDescarga { hechos: number; total: number; fotos: number; fallidas: number; sinRed: boolean }
/** Lo que quedó guardado: id del nodo → versión descargada, y cuándo terminó la última descarga completa. */
export interface EstadoDescarga { versiones: Record<string, number>; fecha: string | null }

const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/** Una línea sobre lo descargado: durante la descarga, al terminar o sin red. */
export function textoDescarga(nodos: { id: string; version: number }[], g: EstadoDescarga, a: AvanceDescarga | null): string {
  if (a && a.hechos < a.total && !a.sinRed) return `Descargando ${a.hechos + 1} de ${a.total}…${a.fotos ? ` ${a.fotos} ${a.fotos === 1 ? "foto" : "fotos"}.` : ""}`;
  const listos = nodos.filter(n => g.versiones[n.id] === n.version).length;
  const base = listos === nodos.length ? (nodos.length === 1 ? "El nodo está" : `Los ${nodos.length} nodos están`) + " en este dispositivo"
    : `${listos} de ${nodos.length} en este dispositivo`;
  const cuando = g.fecha ? ` · última descarga ${fecha(g.fecha)}` : "";
  const falla = a?.sinRed ? ". Se cortó la señal: toca Descargar para seguir." : a?.fallidas ? `. ${a.fallidas} ${a.fallidas === 1 ? "foto no se pudo" : "fotos no se pudieron"} bajar; toca Descargar para reintentar.` : ".";
  return base + cuando + falla;
}

