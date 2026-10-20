import { acomodar, ESTRUCTURAS, estructuraPorTipo, medidasEquipo, type Posicion } from "@compuzells/core";
import { useCatalogStore } from "../store/catalogStore";
import type { Container, DeviceInstance, ID } from "../types";

/** Estructura a escala de un contenedor: la elegida o la de su tipo. */
export const estructuraDe = (c: Container) => (c.estructura && ESTRUCTURAS[c.estructura] ? c.estructura : estructuraPorTipo(c.typeId));

export const medidasDeModelo = (modelId: ID) => medidasEquipo(modelId, useCatalogStore.getState().fichas[modelId]);

/**
 * Lugar para cada equipo del contenedor que aún no tiene uno: los ya acomodados se respetan y los
 * demás toman el primer hueco libre, en orden. Un equipo que ya no cabe se queda sin lugar.
 */
export function acomodarPendientes(contenedor: Container, devices: Record<ID, DeviceInstance>): Record<ID, Posicion> {
  const estructura = estructuraDe(contenedor);
  const dentro = Object.values(devices).filter(d => d.containerId === contenedor.id);
  const ocupados = dentro.filter(d => d.montaje)
    .map(d => ({ id: d.id, modeloId: d.modelId, medidas: medidasDeModelo(d.modelId), posicion: d.montaje! }));
  const nuevos: Record<ID, Posicion> = {};
  for (const d of dentro.filter(o => !o.montaje)) {
    const medidas = medidasDeModelo(d.modelId);
    const posicion = acomodar(estructura, ocupados, { modeloId: d.modelId, medidas });
    if (!posicion) continue;
    nuevos[d.id] = posicion;
    ocupados.push({ id: d.id, modeloId: d.modelId, medidas, posicion });
  }
  return nuevos;
}
