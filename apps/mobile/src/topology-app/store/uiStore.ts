import { create } from "zustand";

interface UiState {
  /** false = la guía de bienvenida aún no se ha visto */
  guideSeen: boolean;
  dismissGuide: () => void;
}

/** Estado de UI no-datos: guarda si el usuario ya vio la guía de bienvenida
 *  para no mostrarla cada vez (persistido localmente). */
export const useUiStore = create<UiState>()(
    (set) => ({
      guideSeen: false,
      dismissGuide: () => set({ guideSeen: true }),
    })
);
