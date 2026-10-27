import { validarOcupacion, type FichaModelo, type Hallazgo } from "@compuzells/core";
import type { Connection, DeviceInstance, ID } from "../types";
import { conexionesActivas } from "./estados";

type Extremo = { deviceId: ID; portId?: string };

/** Revisa si alguno de los dos puertos ya tiene todos los cables que admite.
 *  Solo aplica a puertos que existen en la ficha del modelo; `ignorar` es la
 *  conexión que se está editando. */
export function hallazgoOcupacion(
  connections: Record<ID, Connection>,
  devices: Record<ID, DeviceInstance>,
  fichas: Record<ID, FichaModelo>,
  a: Extremo,
  b: Extremo,
  ignorar?: ID,
): Hallazgo | null {
  const lado = ({ deviceId, portId }: Extremo) => {
    const ficha = fichas[devices[deviceId]?.modelId];
    const puerto = ficha?.puertos.find((p) => p.id === portId);
    return ficha && puerto ? { equipoId: deviceId, ficha, puerto } : null;
  };
  const la = lado(a), lb = lado(b);
  if (!la || !lb) return null;
  // un cable marcado no ocupa el puerto: el de reemplazo se pone al lado sin borrar el viejo
  const conexiones = conexionesActivas(connections, devices).map((c) => ({
    id: c.id, desde: c.sourceDeviceId, puertoDesde: c.sourcePort ?? "", hacia: c.targetDeviceId, puertoHacia: c.targetPort ?? "",
  }));
  return validarOcupacion(conexiones, la, lb, ignorar);
}
