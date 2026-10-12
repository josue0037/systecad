import { conductorHermano, esConductorOculto, type ConexionDiagrama, type FichaModelo } from "@compuzells/core";
import type { Connection, DeviceInstance, ID } from "../types";

type Conexiones = Record<ID, Connection>;
type Equipos = Record<ID, DeviceInstance>;
type Fichas = Record<ID, FichaModelo>;

const aCore = (c: Connection): ConexionDiagrama => ({
  id: c.id, desde: c.sourceDeviceId, puertoDesde: c.sourcePort ?? "", hacia: c.targetDeviceId, puertoHacia: c.targetPort ?? "",
});

const fichaDe = (devices: Equipos, fichas: Fichas) => (equipoId: string) => fichas[devices[equipoId]?.modelId];

/** Ids de todos los conductores del mismo cable: el tocado y, si es un cable con plug, su otro polo. */
export function idsDelCable(connections: Conexiones, devices: Equipos, fichas: Fichas, id: ID): ID[] {
  const conexion = connections[id];
  if (!conexion) return [];
  const hermano = conductorHermano(aCore(conexion), Object.values(connections).map(aCore), fichaDe(devices, fichas));
  return hermano ? [id, hermano.id] : [id];
}

/** Conductores negativos de cables jack a jack: se guardan, pero no se dibujan ni se listan aparte. */
export function conductoresOcultos(connections: Conexiones, devices: Equipos, fichas: Fichas): Set<ID> {
  const todas = Object.values(connections).map(aCore);
  const de = fichaDe(devices, fichas);
  return new Set(todas.filter((c) => esConductorOculto(c, todas, de)).map((c) => c.id));
}
