import { create } from "zustand";
import { useDataStore } from "./dataStore";

/** Lo que se puede deshacer: el contenido del diagrama, no el catálogo ni los metadatos. */
type Foto = Pick<ReturnType<typeof useDataStore.getState>, "buildings" | "containers" | "devices" | "connections">;

const LIMITE = 50;
/** Cambios seguidos dentro de esta ventana (un arrastre, un formulario que toca varias cosas) son un solo paso. */
const AGRUPAR_MS = 400;

interface Historial {
  pasado: Foto[];
  futuro: Foto[];
  deshacer: () => boolean;
  rehacer: () => boolean;
  reiniciar: () => void;
}

const foto = (s: ReturnType<typeof useDataStore.getState>): Foto =>
  ({ buildings: s.buildings, containers: s.containers, devices: s.devices, connections: s.connections });

let aplicando = false;
let ultimoCambio = 0;

export const useHistorial = create<Historial>()((set, get) => ({
  pasado: [],
  futuro: [],
  deshacer: () => {
    const { pasado, futuro } = get();
    const anterior = pasado[pasado.length - 1];
    if (!anterior) return false;
    set({ pasado: pasado.slice(0, -1), futuro: [...futuro, foto(useDataStore.getState())] });
    aplicar(anterior);
    return true;
  },
  rehacer: () => {
    const { pasado, futuro } = get();
    const siguiente = futuro[futuro.length - 1];
    if (!siguiente) return false;
    set({ futuro: futuro.slice(0, -1), pasado: [...pasado, foto(useDataStore.getState())] });
    aplicar(siguiente);
    return true;
  },
  reiniciar: () => { ultimoCambio = 0; set({ pasado: [], futuro: [] }); },
}));

function aplicar(f: Foto) {
  aplicando = true;
  try {
    useDataStore.setState(f);
    useDataStore.getState().recomputeDiagramStatus();
  } finally {
    aplicando = false;
    ultimoCambio = 0;
  }
}

useDataStore.subscribe((next, previous) => {
  if (aplicando) return;
  const cambio = next.buildings !== previous.buildings || next.containers !== previous.containers ||
    next.devices !== previous.devices || next.connections !== previous.connections;
  if (!cambio) return;
  const ahora = Date.now();
  const agrupar = ahora - ultimoCambio < AGRUPAR_MS;
  ultimoCambio = ahora;
  if (agrupar) return;
  const { pasado } = useHistorial.getState();
  useHistorial.setState({ pasado: [...pasado, foto(previous)].slice(-LIMITE), futuro: [] });
});
