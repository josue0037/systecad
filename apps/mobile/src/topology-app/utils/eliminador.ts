import { colorMedio, conductoresDeCable, eliminadorDe, entradaJackUnica, medioCable, planoVista, plugUnico } from "@compuzells/core";
import { useCatalogStore } from "../store/catalogStore";
import { useDataStore } from "../store/dataStore";
import type { ID } from "../types";

/**
 * Tras agregar un equipo que se alimenta por un solo jack (MikroTik, TP-Link…),
 * pone a su lado el eliminador de fábrica ya conectado. Si el catálogo no tiene
 * ese eliminador, no agrega nada. Devuelve el id del eliminador agregado.
 */
export function agregarEliminador(equipoId: ID): ID | undefined {
  const datos = useDataStore.getState();
  const catalogo = useCatalogStore.getState();
  const equipo = datos.devices[equipoId];
  const ficha = equipo && catalogo.fichas[equipo.modelId];
  if (!ficha) return undefined;
  const eliminador = eliminadorDe(ficha, Object.values(catalogo.fichas));
  const entrada = entradaJackUnica(ficha);
  const plug = eliminador && plugUnico(eliminador);
  if (!eliminador || !entrada || !plug || !datos.deviceModels[eliminador.id]) return undefined;

  // dentro de un contenedor o edificio se acomoda solo; suelto, va a la derecha del equipo
  const nuevo = datos.addDevice({
    modelId: eliminador.id, status: "operativo", containerId: equipo.containerId, buildingId: equipo.buildingId,
    x: equipo.x + (planoVista(ficha)?.ancho ?? 300) + 60, y: equipo.y,
  });
  const etiqueta = catalogo.cableTypes.find(t => t.label.toLowerCase() === "cd") ?? catalogo.addCableType("CD");
  for (const [pa, pb] of conductoresDeCable({ ficha: eliminador, puerto: plug }, { ficha, puerto: entrada })) {
    useDataStore.getState().addConnection({ sourceDeviceId: nuevo.id, sourcePort: pa.id, targetDeviceId: equipoId, targetPort: pb.id,
      cableTypeId: etiqueta.id, color: colorMedio(medioCable(pa, pb), pa.polaridad ?? pb.polaridad) });
  }
  return nuevo.id;
}
