/**
 * Cola de envíos hechos sin internet: reportes / observaciones y solicitudes
 * de cambio de un nodo compartido. Se mandan solos al volver la conexión.
 *
 * Para no chocar: antes de mandar se lee la versión actual del nodo. Si
 * mientras no había internet alguien publicó otra versión, no se manda nada:
 * se le pregunta al técnico si lo manda así (hecho sobre la versión anterior)
 * o si prefiere cambiarlo antes de enviar.
 *
 * Este módulo no depende del navegador para poder probarlo en node.
 */

export interface CuerpoAviso {
  version: number; tipo: "reporte" | "observacion"; motivo?: "roto" | "fuera-de-lugar" | "distinto-a-foto" | "otro";
  objetivoTipo?: "equipo" | "contenedor" | "edificio" | "cable"; objetivoId?: string; objetivoNombre?: string;
  texto: string; fotos: string[];
}
export interface CuerpoPropuesta { base: number; datos: string; texto: string; fotos: string[] }

/**
 * esperando: se manda en cuanto haya red · cambio: el nodo avanzó, falta que
 * el técnico decida · sesion: la sesión venció, hay que volver a entrar ·
 * error: el servidor no lo aceptó (mensaje).
 */
export type EstadoEnvio = "esperando" | "cambio" | "sesion" | "error";

interface Comun {
  id: string;
  /** Nodo compartido y su nombre (para la lista sin abrirlo). */
  nodo: string; nombreNodo: string;
  /** ISO */
  creado: string;
  estado: EstadoEnvio;
  /** Con estado "cambio": la versión que tiene ahora el nodo. */
  versionActual?: number;
  mensaje?: string;
}
export type EnvioPendiente =
  | Comun & { tipo: "aviso"; cuerpo: CuerpoAviso }
  /** borradorId: el borrador local (Mis nodos) del que salió; al mandarse se marca como enviado. */
  | Comun & { tipo: "propuesta"; cuerpo: CuerpoPropuesta; borradorId: string };

export const nuevoIdEnvio = () => `envio-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 7)}`;

/** La versión sobre la que se hizo lo que espera envío. */
export const versionDe = (e: EnvioPendiente) => e.tipo === "aviso" ? e.cuerpo.version : e.cuerpo.base;

/**
 * Qué hacer con un envío ya con red, sabiendo la versión actual del nodo.
 * `forzar`: el técnico ya dijo "mandar así".
 */
export function decidir(e: EnvioPendiente, versionActual: number, forzar = false): "mandar" | "preguntar" {
  if (forzar) return "mandar";
  return versionActual === versionDe(e) ? "mandar" : "preguntar";
}

/** "El reporte «cable roto»" / "La solicitud de cambio". */
export function nombreEnvio(e: EnvioPendiente): string {
  if (e.tipo === "propuesta") return "Tu solicitud de cambio";
  const corto = e.cuerpo.texto.length > 40 ? `${e.cuerpo.texto.slice(0, 40)}…` : e.cuerpo.texto;
  return `${e.cuerpo.tipo === "reporte" ? "Tu reporte" : "Tu observación"} «${corto}»`;
}

/** El aviso cuando el nodo cambió mientras no había internet. */
export function textoCambio(e: EnvioPendiente): string {
  const actual = e.versionActual ?? versionDe(e);
  return `Mientras no tenías internet, ${e.nombreNodo} pasó de la versión ${versionDe(e)} a la ${actual}. ` +
    `${nombreEnvio(e)} se hizo sobre la versión ${versionDe(e)}. ` +
    (e.tipo === "aviso"
      ? "Puedes mandarlo así (quedará marcado con la versión anterior) o cambiarlo antes de enviar."
      : "Puedes mandarla así (el validador la junta con lo nuevo) o revisarla sobre la versión nueva antes de enviar.");
}

export function textoEstado(e: EnvioPendiente): string {
  if (e.estado === "cambio") return `El nodo cambió (v${versionDe(e)} → v${e.versionActual ?? "?"}): elige qué hacer`;
  if (e.estado === "sesion") return "Tu sesión venció: vuelve a entrar para mandarlo";
  if (e.estado === "error") return e.mensaje ?? "El servidor no lo aceptó";
  return "Se manda al volver el internet";
}

/** Una propuesta encolada reemplaza a otra del mismo borrador (la última es la que vale). */
export function conNuevo(cola: EnvioPendiente[], nuevo: EnvioPendiente): EnvioPendiente[] {
  const resto = nuevo.tipo === "propuesta" ? cola.filter(e => !(e.tipo === "propuesta" && e.borradorId === nuevo.borradorId)) : cola;
  return [...resto, nuevo];
}
