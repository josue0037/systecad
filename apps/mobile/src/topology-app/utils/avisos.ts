import { fuentesPoeCompatibles, validarDiagrama, type FichaModelo } from "@compuzells/core";
import type { AvisoAgrupado } from "../components/AvisosDiagrama";
import { useCatalogStore } from "../store/catalogStore";
import { useDataStore } from "../store/dataStore";
import { conexionesActivas, situacionCable } from "./estados";
import { conductoresOcultos } from "./cablePar";
import type { Connection, DeviceInstance, ID } from "../types";

export type Validaciones = Record<string, { nivel: "OK" | "AVISO" | "BLOQUEO"; hallazgos: { nivel: "AVISO" | "BLOQUEO"; codigo?: string; mensaje: string; sugerencia?: string }[] }>;

/** Un aviso por mensaje y par de equipos (QA-06): sin repetir el mismo texto
 *  y diciendo a qué equipos afecta. */
export function agruparAvisos(validaciones: Validaciones): AvisoAgrupado[] {
  const { connections, devices, deviceModels } = useDataStore.getState();
  const nombre = (deviceId: string) => {
    const m = deviceModels[devices[deviceId]?.modelId];
    return m?.model ? `${m.brand ?? ""} ${m.model}`.trim() : m?.name ?? "Equipo";
  };
  const vistos = new Map<string, AvisoAgrupado>();
  for (const [conexionId, resultado] of Object.entries(validaciones)) {
    const c = connections[conexionId];
    const equipos = c ? `${nombre(c.sourceDeviceId)} ↔ ${nombre(c.targetDeviceId)}` : "Conexión";
    for (const h of resultado.hallazgos) {
      const pareja = c ? [c.sourceDeviceId, c.targetDeviceId].sort().join("|") : conexionId;
      const clave = `${pareja}|${h.codigo ?? h.mensaje}`;
      const mensaje = h.sugerencia ? `${h.mensaje} ${h.sugerencia}` : h.mensaje;
      if (!vistos.has(clave)) vistos.set(clave, { equipos, nivel: h.nivel, mensaje, codigo: h.codigo });
    }
  }
  return [...vistos.values()].sort((a, b) => (a.nivel === b.nivel ? 0 : a.nivel === "BLOQUEO" ? -1 : 1));
}

/** Valida el diagrama actual con las fichas cargadas y agrupa los avisos. */
export function calcularAvisos(): AvisoAgrupado[] {
  const data = useDataStore.getState();
  const fichas = useCatalogStore.getState().fichas;
  const devices = Object.values(data.devices).filter(d => fichas[d.modelId]);
  const conexiones = conexionesActivas(data.connections, data.devices).filter(c =>
    fichas[data.devices[c.sourceDeviceId]?.modelId] && fichas[data.devices[c.targetDeviceId]?.modelId] && c.sourcePort && c.targetPort);
  const resultados = validarDiagrama(Object.values(fichas), devices.map(d => ({ id: d.id, modeloId: fichas[d.modelId].id,
    ajustes: d.ajustes })), conexiones.map(c => ({ id: c.id, desde: c.sourceDeviceId, puertoDesde: c.sourcePort!,
    hacia: c.targetDeviceId, puertoHacia: c.targetPort! })), {});
  return [...agruparAvisos(Object.fromEntries(resultados)), ...avisosDeCampo(data.devices, data.connections, fichas)];
}

/** Lo marcado en campo: un resumen del nodo y cada cable que sigue puesto en un puerto que no funciona. */
export function avisosDeCampo(devices: Record<ID, DeviceInstance>, connections: Record<ID, Connection>, fichas: Record<ID, FichaModelo>): AvisoAgrupado[] {
  const puertos = Object.values(devices).reduce((n, d) => n + Object.keys(d.puertosEstado ?? {}).length, 0);
  // un cable con plug son dos conductores con la misma marca: cuenta como uno
  const ocultos = conductoresOcultos(connections, devices, fichas);
  const cables = Object.values(connections).filter(c => c.estado && !ocultos.has(c.id)).length;
  const nombre = (id: ID) => fichas[devices[id]?.modelId]?.modelo ?? "Equipo";
  const avisos: AvisoAgrupado[] = [];
  if (puertos || cables) avisos.push({ equipos: "Nodo", nivel: "AVISO", codigo: "CAMPO_MARCAS", mensaje: [
    puertos ? `${puertos} ${puertos === 1 ? "puerto" : "puertos"}` : "", cables ? `${cables} ${cables === 1 ? "cable" : "cables"}` : ""]
    .filter(Boolean).join(" y ") + " con problema (No funciona o Deshabilitado)." });
  for (const c of Object.values(connections)) {
    if (ocultos.has(c.id) || situacionCable(c, devices, fichas) !== "puerto-roto") continue;
    avisos.push({ equipos: `${nombre(c.sourceDeviceId)} ↔ ${nombre(c.targetDeviceId)}`, nivel: "AVISO", codigo: "CAMPO_PUERTO_ROTO",
      mensaje: "El cable sigue puesto en un puerto marcado como No funciona: cámbialo de puerto o marca el cable." });
  }
  return avisos;
}

/** Guía para pasar de 12 V a PoE de 48–56 V con las fuentes que declara el catálogo. */
export function textoGuiaPoe(fichas: FichaModelo[]): string {
  const disponibles48 = fuentesPoeCompatibles(fichas, 48);
  const disponibles56 = fuentesPoeCompatibles(fichas, 56);
  const fuente48 = disponibles48.length ? `Fuentes PoE de 48 V declaradas: ${disponibles48.map(f => `${f.marca ?? ""} ${f.modelo}`).join(", ")}.`
    : "El catálogo accesible no tiene una fuente PoE de 48 V declarada.";
  return `Para llevar 12 V a PoE de 48–56 V necesitas una fuente o elevador compatible. ${fuente48} ${disponibles56.length ? "Revisa el voltaje de las fuentes de 56 V." : "No hay una fuente de 56 V declarada."} El RBGPoE es pasivo: entrega el voltaje de entrada y no eleva 12 V.`;
}
