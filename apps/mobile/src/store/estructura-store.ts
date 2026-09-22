import { create } from 'zustand';
import { Nodo } from '../api/resources';

interface EstructuraState {
  /** Nodo cuya topología interna se está editando (null = lienzo cerrado). */
  nodo: Nodo | null;
  abrir: (nodo: Nodo) => void;
  cerrar: () => void;
}

export const useEstructuraStore = create<EstructuraState>()((set) => ({
  nodo: null,
  abrir: (nodo) => set({ nodo }),
  cerrar: () => set({ nodo: null }),
}));