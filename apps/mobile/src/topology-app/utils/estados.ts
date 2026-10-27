import { medioCable, poloPrincipalDeJack, polaridadPar, type FichaModelo } from "@compuzells/core";
import type { Connection, DeviceInstance, EstadoMarca, ID, Marca } from "../types";

type Puerto = FichaModelo["puertos"][number];

export const TEXTO_ESTADO: Record<EstadoMarca, string> = { "no-funciona": "No funciona", deshabilitado: "Deshabilitado" };
export const COLOR_ESTADO: Record<EstadoMarca, string> = { "no-funciona": "#DC2626", deshabilitado: "#6B7280" };

const OTRO = "Otro";

/** Motivos que se ven en sitio, según el conector del puerto o borne. */
export function motivosPuerto(p: Pick<Puerto, "tipo" | "conector">): string[] {
  const f = p.conector.familia;
  if (f === "RJ45" || f === "SFP") return ["Sin enlace", "LED apagado", "Pin doblado o roto", "Pestaña rota", "Quemado por descarga",
    "Negocia a menor velocidad", "Apagado en configuración", "Reservado", OTRO];
  if (f === "SC" || f === "LC" || f === "FUSION" || p.tipo === "fibra") return ["Conector sucio", "Adaptador roto", "Sin potencia",
    "Alta atenuación", "Fibra rota", OTRO];
  if (f === "AC" || p.tipo === "ac") return ["Sin voltaje", "Contacto flojo", "Quemado", OTRO];
  if (f === "RP-SMA" || f === "N" || p.tipo === "rf") return ["Conector flojo", "Rosca dañada", "Humedad u óxido", "Sin señal", OTRO];
  return ["Sin voltaje", "Sulfatado u oxidado", "Tornillo barrido", "Borne flojo", "Plástico derretido", "Falso contacto", OTRO];
}

export const MOTIVOS_CABLE = ["Cortado", "Conector o plug roto", "Sin continuidad", "Aislante dañado", "Empalme o fusión mala",
  "Expuesto al sol", "Mal etiquetado", "Desconectado a propósito", "De reserva", OTRO];

/** Qué se mide en sitio: voltaje en CD y CA, potencia óptica en fibra y SFP; en UTP no se pide. */
export function unidadPuerto(p: Pick<Puerto, "tipo" | "conector">): "V" | "dBm" | undefined {
  if (p.tipo === "fibra" || p.tipo === "sfp" || ["SC", "LC", "SFP"].includes(p.conector.familia)) return "dBm";
  if (["FV", "bateria", "carga-cd", "ac"].includes(p.tipo) || ["MC4", "TERMINAL", "AC", "DC-JACK"].includes(p.conector.familia)) return "V";
  return undefined;
}

export function unidadCable(pA?: Puerto, pB?: Puerto): "V" | "dBm" | undefined {
  if (!pA || !pB) return undefined;
  const medio = medioCable(pA, pB);
  return medio === "fibra" ? "dBm" : medio === "cd" || medio === "ca" ? "V" : undefined;
}

const esTexto = (v: unknown) => typeof v === "string";
const opcionalTexto = (v: unknown) => v === undefined || (esTexto(v) && (v as string).length <= 500);

/** Lo guardado viene del navegador o de un archivo: una marca mal formada se descarta sola. */
export function marcaValida(v: unknown): v is Marca {
  if (!v || typeof v !== "object" || Array.isArray(v)) return false;
  const m = v as Record<string, unknown>;
  const medicion = m.medicion as Record<string, unknown> | undefined;
  return (m.estado === "no-funciona" || m.estado === "deshabilitado") && esTexto(m.fecha) &&
    opcionalTexto(m.motivo) && opcionalTexto(m.nota) && opcionalTexto(m.autor) &&
    (medicion === undefined || (typeof medicion === "object" && medicion !== null && typeof medicion.valor === "number" &&
      Number.isFinite(medicion.valor) && (medicion.unidad === "V" || medicion.unidad === "dBm")));
}

/** Clave con que se guarda la marca: en un jack, ambos polos comparten la del polo +. */
export function clavePuerto(ficha: FichaModelo | undefined, puertoId: string): string {
  const puerto = ficha?.puertos.find(p => p.id === puertoId);
  return ficha && puerto ? poloPrincipalDeJack(ficha, puerto).id : puertoId;
}

export function marcaDePuerto(d: Pick<DeviceInstance, "puertosEstado"> | undefined, ficha: FichaModelo | undefined, puertoId?: string): Marca | undefined {
  if (!d?.puertosEstado || !puertoId) return undefined;
  return d.puertosEstado[clavePuerto(ficha, puertoId)];
}

/** Bornes marcados de todo el lienzo como `equipo:puerto` (los dos polos de un jack), para el botón !. */
export function puertosNoDisponibles(devices: Record<ID, DeviceInstance>, fichas: Record<ID, FichaModelo>): Set<string> {
  const fuera = new Set<string>();
  for (const d of Object.values(devices)) {
    const ficha = fichas[d.modelId];
    for (const id of Object.keys(d.puertosEstado ?? {})) {
      fuera.add(`${d.id}:${id}`);
      const puerto = ficha?.puertos.find(p => p.id === id);
      const par = ficha && puerto && puerto.conector.familia === "DC-JACK" ? polaridadPar(ficha, puerto) : undefined;
      if (par) fuera.add(`${d.id}:${par.id}`);
    }
  }
  return fuera;
}

/**
 * Para el análisis (energía, avisos, ocupación, !) un cable marcado o de un
 * equipo retirado cuenta como desconectado, igual que en sitio. Se sigue dibujando.
 */
export function cableActivo(c: Pick<Connection, "estado" | "sourceDeviceId" | "targetDeviceId">, devices: Record<ID, Pick<DeviceInstance, "status">>): boolean {
  return !c.estado && devices[c.sourceDeviceId]?.status !== "retirado" && devices[c.targetDeviceId]?.status !== "retirado";
}

export const conexionesActivas = (connections: Record<ID, Connection>, devices: Record<ID, DeviceInstance>): Connection[] =>
  Object.values(connections).filter(c => cableActivo(c, devices));

export const fechaCorta = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-MX", { day: "numeric", month: "short" });
};

/** "No funciona · Sin enlace · −23.5 dBm · 27 oct · Josue" */
export function textoMarca(m: Marca): string {
  return [TEXTO_ESTADO[m.estado], m.motivo, m.medicion ? `${m.medicion.valor} ${m.medicion.unidad}` : undefined, fechaCorta(m.fecha), m.autor]
    .filter(Boolean).join(" · ");
}

/** Lo que se dice al intentar poner un cable en un puerto marcado. */
export function mensajeBloqueo(m: Marca, nombrePuerto: string): string {
  const detalle = [m.motivo?.toLowerCase(), fechaCorta(m.fecha), m.autor].filter(Boolean).join(", ");
  return `${nombrePuerto} está marcado como ${TEXTO_ESTADO[m.estado]}${detalle ? ` (${detalle})` : ""}: no admite cables nuevos. Quita la marca si ya se reparó.`;
}

/** Arma la marca nueva conservando lo que ya tenía si solo cambia el estado. */
export function nuevaMarca(estado: EstadoMarca, previa: Marca | undefined, autor: string | undefined, ahora = new Date()): Marca {
  return { ...(previa ?? {}), estado, fecha: ahora.toISOString(), ...(autor ? { autor } : {}) };
}

export type SituacionCable = EstadoMarca | "retirado" | "puerto-roto";

/** Cómo se dibuja un cable: marcado, de un equipo retirado, o sano pero en un puerto que no funciona. */
export function situacionCable(c: Connection, devices: Record<ID, DeviceInstance>, fichas: Record<ID, FichaModelo>): SituacionCable | undefined {
  if (c.estado) return c.estado.estado;
  const a = devices[c.sourceDeviceId], b = devices[c.targetDeviceId];
  if (a?.status === "retirado" || b?.status === "retirado") return "retirado";
  const roto = (d: DeviceInstance | undefined, puerto?: string) => marcaDePuerto(d, d ? fichas[d.modelId] : undefined, puerto)?.estado === "no-funciona";
  return roto(a, c.sourcePort) || roto(b, c.targetPort) ? "puerto-roto" : undefined;
}
