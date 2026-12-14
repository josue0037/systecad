import React, { createContext, useContext, useState } from "react";
import { create, createStore, useStore, type StateCreator, type StoreApi } from "zustand";
import {
  Building,
  Container,
  Connection,
  DeviceInstance,
  DeviceModel,
  ID,
  TopologyDiagram,
} from "../types";
import { genId } from "../utils/id";
import { acomodarPendientes } from "../utils/montaje";

interface DataState {
  diagram: TopologyDiagram;
  buildings: Record<ID, Building>;
  containers: Record<ID, Container>;
  deviceModels: Record<ID, DeviceModel>;
  devices: Record<ID, DeviceInstance>;
  connections: Record<ID, Connection>;

  // --- edificio ---
  addBuilding: (b: Omit<Building, "id">) => Building;
  updateBuilding: (id: ID, patch: Partial<Building>) => void;
  /** mode "release": libera los hijos al lienzo suelto. mode "all": borra todo. */
  deleteBuilding: (id: ID, mode: "release" | "all") => void;

  // --- contenedor ---
  addContainer: (c: Omit<Container, "id" | "photos">) => Container;
  updateContainer: (id: ID, patch: Partial<Container>) => void;
  deleteContainer: (id: ID, mode: "release" | "all") => void;

  // --- modelos de dispositivo (atributos compartidos / catálogo) ---
  addDeviceModel: (m: Omit<DeviceModel, "id">) => DeviceModel;
  updateDeviceModel: (id: ID, patch: Partial<DeviceModel>) => void;
  deleteDeviceModel: (id: ID) => void;

  // --- instancia de dispositivo ---
  addDevice: (d: Omit<DeviceInstance, "id" | "photos" | "config"> & { config?: DeviceInstance["config"] }) => DeviceInstance;
  updateDevice: (id: ID, patch: Partial<DeviceInstance>) => void;
  deleteDevice: (id: ID) => void;
  moveDevice: (id: ID, x: number, y: number) => void;
  moveContainer: (id: ID, x: number, y: number) => void;
  moveBuilding: (id: ID, x: number, y: number) => void;

  // --- conexiones ---
  addConnection: (c: Omit<Connection, "id">) => Connection;
  updateConnection: (id: ID, patch: Partial<Connection>) => void;
  deleteConnection: (id: ID) => void;

  /** "saca" un dispositivo que vive dentro de un edificio/contenedor al lienzo
   *  suelto, dejándolo cerca de la posición de su padre (evita apilamientos). */
  releaseDevice: (id: ID) => void;
  /** "saca" un contenedor que vive dentro de un edificio al lienzo suelto. */
  releaseContainer: (id: ID) => void;

  // --- diagrama ---
  /** Da lugar a escala a los equipos del contenedor que no lo tienen. */
  acomodarContenedor: (id: ID) => void;
  /** Guarda de una vez el lugar a escala de varios equipos (un solo paso para deshacer). */
  fijarMontajes: (lugares: Record<ID, NonNullable<DeviceInstance["montaje"]>>) => void;

  updateDiagramMeta: (patch: Partial<TopologyDiagram>) => void;
  recomputeDiagramStatus: () => void;
}

function computeStatus(devices: Record<ID, DeviceInstance>): "operativo" | "mantenimiento" | "falla" {
  const list = Object.values(devices);
  if (list.some((d) => d.status === "falla")) return "falla";
  if (list.some((d) => d.status === "mantenimiento")) return "mantenimiento";
  return "operativo";
}

const crearDatos: StateCreator<DataState> = (set, get) => ({
      diagram: {
        id: genId("diag"),
        name: "Nuevo diagrama",
        operativeStatus: "operativo",
      },
      buildings: {},
      containers: {},
      deviceModels: {},
      devices: {},
      connections: {},

      addBuilding: (b) => {
        const building: Building = { ...b, id: genId("bld") };
        set((s) => ({ buildings: { ...s.buildings, [building.id]: building } }));
        return building;
      },
      updateBuilding: (id, patch) =>
        set((s) => ({ buildings: { ...s.buildings, [id]: { ...s.buildings[id], ...patch } } })),
      deleteBuilding: (id, mode) => {
        const s = get();
        const childContainers = Object.values(s.containers).filter((c) => c.buildingId === id);
        const childDevices = Object.values(s.devices).filter((d) => d.buildingId === id && !d.containerId);
        if (mode === "all") {
          childContainers.forEach((c) => get().deleteContainer(c.id, "all"));
          childDevices.forEach((d) => get().deleteDevice(d.id));
        } else {
          // liberar: quitan referencia al edificio y se distribuyen cerca de
          // la posición que tenía el edificio para que no queden apilados
          set((st) => {
            const containers = { ...st.containers };
            childContainers.forEach((c, i) => {
              containers[c.id] = { ...c, buildingId: undefined, x: c.x + i * 30, y: c.y + i * 30 };
            });
            const devices = { ...st.devices };
            childDevices.forEach((d, i) => {
              devices[d.id] = {
                ...d,
                buildingId: undefined,
                x: d.x + 90 + i * 30,
                y: d.y + i * 30,
              };
            });
            return { containers, devices };
          });
        }
        set((st) => {
          const buildings = { ...st.buildings };
          delete buildings[id];
          return { buildings };
        });
        get().recomputeDiagramStatus();
      },

      addContainer: (c) => {
        const container: Container = { ...c, id: genId("cnt"), photos: [] };
        set((s) => ({ containers: { ...s.containers, [container.id]: container } }));
        return container;
      },
      updateContainer: (id, patch) => {
        const previo = get().containers[id];
        set((s) => ({ containers: { ...s.containers, [id]: { ...s.containers[id], ...patch } } }));
        // otra estructura (o tipo) cambia los lugares: se acomoda todo de nuevo
        if (previo && (patch.estructura !== undefined && patch.estructura !== previo.estructura || patch.typeId !== undefined && patch.typeId !== previo.typeId)) {
          set((s) => ({ devices: Object.fromEntries(Object.entries(s.devices).map(([k, d]) =>
            [k, d.containerId === id ? { ...d, montaje: undefined } : d])) }));
          get().acomodarContenedor(id);
        }
      },
      deleteContainer: (id, mode) => {
        const s = get();
        const childDevices = Object.values(s.devices).filter((d) => d.containerId === id);
        if (mode === "all") {
          childDevices.forEach((d) => get().deleteDevice(d.id));
        } else {
          set((st) => {
            const devices = { ...st.devices };
            childDevices.forEach((d, i) => {
              devices[d.id] = {
                ...d,
                containerId: undefined,
                montaje: undefined,
                // se reparten alrededor del contenedor para no quedar encimados
                x: d.x + i * 30,
                y: d.y + i * 30,
              };
            });
            return { devices };
          });
        }
        set((st) => {
          const containers = { ...st.containers };
          delete containers[id];
          return { containers };
        });
        get().recomputeDiagramStatus();
      },

      addDeviceModel: (m) => {
        const model: DeviceModel = { ...m, id: genId("mdl") };
        set((s) => ({ deviceModels: { ...s.deviceModels, [model.id]: model } }));
        return model;
      },
      updateDeviceModel: (id, patch) =>
        set((s) => ({ deviceModels: { ...s.deviceModels, [id]: { ...s.deviceModels[id], ...patch } } })),
      deleteDeviceModel: (id) =>
        set((s) => {
          const deviceModels = { ...s.deviceModels };
          delete deviceModels[id];
          return { deviceModels };
        }),

      addDevice: (d) => {
        const device: DeviceInstance = { ...d, id: genId("dev"), photos: [], config: d.config ?? [] };
        set((s) => ({ devices: { ...s.devices, [device.id]: device } }));
        if (device.containerId) get().acomodarContenedor(device.containerId);
        get().recomputeDiagramStatus();
        return get().devices[device.id];
      },
      updateDevice: (id, patch) => {
        const previo = get().devices[id];
        // al cambiar de contenedor su lugar anterior ya no sirve
        const cambia = "containerId" in patch && patch.containerId !== previo?.containerId && !("montaje" in patch);
        set((s) => ({ devices: { ...s.devices, [id]: { ...s.devices[id], ...patch, ...(cambia ? { montaje: undefined } : {}) } } }));
        const contenedor = get().devices[id]?.containerId;
        if (cambia && contenedor) get().acomodarContenedor(contenedor);
        get().recomputeDiagramStatus();
      },
      deleteDevice: (id) => {
        set((s) => {
          const devices = { ...s.devices };
          delete devices[id];
          const connections = { ...s.connections };
          Object.values(connections).forEach((c) => {
            if (c.sourceDeviceId === id || c.targetDeviceId === id) delete connections[c.id];
          });
          return { devices, connections };
        });
        get().recomputeDiagramStatus();
      },
      moveDevice: (id, x, y) =>
        set((s) => ({ devices: { ...s.devices, [id]: { ...s.devices[id], x, y } } })),
      moveContainer: (id, x, y) =>
        set((s) => ({ containers: { ...s.containers, [id]: { ...s.containers[id], x, y } } })),
      moveBuilding: (id, x, y) =>
        set((s) => ({ buildings: { ...s.buildings, [id]: { ...s.buildings[id], x, y } } })),

      addConnection: (c) => {
        const connection: Connection = { creadoEn: Date.now(), ...c, photos: c.photos ?? [], id: genId("conn") };
        set((s) => ({ connections: { ...s.connections, [connection.id]: connection } }));
        return connection;
      },
      updateConnection: (id, patch) =>
        set((s) => ({ connections: { ...s.connections, [id]: { ...s.connections[id], ...patch } } })),
      deleteConnection: (id) =>
        set((s) => {
          const connections = { ...s.connections };
          delete connections[id];
          return { connections };
        }),

      releaseDevice: (id) => {
        const s = get();
        const d = s.devices[id];
        if (!d) return;
        const siblings = Object.values(s.devices).filter(
          (o) => o.containerId === d.containerId || (o.buildingId === d.buildingId && o.containerId === undefined)
        );
        const j = Math.max(0, siblings.findIndex((o) => o.id === id));
        let px = d.x;
        let py = d.y;
        if (d.containerId) {
          const c = s.containers[d.containerId];
          if (c) {
            px = c.x;
            py = c.y;
          }
        } else if (d.buildingId) {
          const b = s.buildings[d.buildingId];
          if (b) {
            px = b.x;
            py = b.y;
          }
        }
        set((st) => {
          const devices = { ...st.devices };
          devices[id] = {
            ...d,
            containerId: undefined,
            buildingId: undefined,
            montaje: undefined,
            x: px + 120 + j * 40,
            y: py + 20 + j * 40,
          };
          return { devices };
        });
        get().recomputeDiagramStatus();
      },

      releaseContainer: (id) => {
        const s = get();
        const c = s.containers[id];
        if (!c) return;
        const siblings = Object.values(s.containers).filter((o) => o.buildingId === c.buildingId);
        const j = Math.max(0, siblings.findIndex((o) => o.id === id));
        let px = c.x;
        let py = c.y;
        if (c.buildingId) {
          const b = s.buildings[c.buildingId];
          if (b) {
            px = b.x;
            py = b.y;
          }
        }
        set((st) => ({
          containers: {
            ...st.containers,
            [id]: { ...c, buildingId: undefined, x: px + 60 + j * 40, y: py + 120 + j * 40 },
          },
        }));
      },

      acomodarContenedor: (id) => {
        const c = get().containers[id];
        if (!c) return;
        const lugares = acomodarPendientes(c, get().devices);
        if (!Object.keys(lugares).length) return;
        set((s) => ({ devices: Object.fromEntries(Object.entries(s.devices).map(([k, d]) =>
          [k, lugares[k] ? { ...d, montaje: lugares[k] } : d])) }));
      },

      fijarMontajes: (lugares) =>
        set((s) => ({ devices: Object.fromEntries(Object.entries(s.devices).map(([k, d]) =>
          [k, lugares[k] ? { ...d, montaje: lugares[k] } : d])) })),

      updateDiagramMeta: (patch) => set((s) => ({ diagram: { ...s.diagram, ...patch } })),

      // Si CUALQUIER dispositivo del diagrama está en "falla", el diagrama
      // (p. ej. la torre) pasa automáticamente a estado "falla". Si no hay
      // ninguno en falla, se usa mantenimiento si aplica, si no, operativo.
      // Un override manual de mantenimiento se respeta salvo que haya una falla real.
      recomputeDiagramStatus: () => {
        const s = get();
        const computed = computeStatus(s.devices);
        set((st) => ({
          diagram: {
            ...st.diagram,
            operativeStatus:
              computed === "falla" ? "falla" : st.diagram.manualStatusOverride ?? computed,
          },
        }));
      },
    });

const almacenPrincipal = create<DataState>()(crearDatos);

/** Datos que reemplazan a los del lienzo principal dentro de un ProveedorDatos (p. ej. una versión que se compara). */
export type DatosLienzo = Pick<DataState, "diagram" | "buildings" | "containers" | "devices" | "connections">;
const ContextoDatos = createContext<StoreApi<DataState> | null>(null);

/**
 * Da a sus hijos (CanvasScreen, formularios…) un almacén propio con estos datos en lugar del lienzo principal.
 * Sirve para dibujar otra versión de un nodo con los mismos modelos 2D, sin tocar lo que el técnico tiene abierto.
 * El almacén se crea una vez: para otros datos, monta el proveedor de nuevo (con otra key).
 */
export function ProveedorDatos({ datos, children }: { datos: DatosLienzo; children: React.ReactNode }) {
  const [almacen] = useState(() => {
    const a = createStore<DataState>()(crearDatos);
    a.setState({ ...datos, deviceModels: almacenPrincipal.getState().deviceModels });
    return a;
  });
  return React.createElement(ContextoDatos.Provider, { value: almacen }, children);
}

function useDatos(): DataState;
function useDatos<T>(selector: (s: DataState) => T): T;
function useDatos<T>(selector?: (s: DataState) => T) {
  const propio = useContext(ContextoDatos);
  return useStore(propio ?? almacenPrincipal, selector ?? ((s: DataState) => s as unknown as T));
}

/**
 * Hook del lienzo. Dentro de un ProveedorDatos lee ese almacén; fuera, el principal.
 * getState/setState/subscribe son siempre del lienzo principal.
 */
export const useDataStore = Object.assign(useDatos, {
  getState: almacenPrincipal.getState,
  getInitialState: almacenPrincipal.getInitialState,
  setState: almacenPrincipal.setState,
  subscribe: almacenPrincipal.subscribe,
});
