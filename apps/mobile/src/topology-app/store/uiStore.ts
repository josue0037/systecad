import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { Platform } from "react-native";

interface UiState {
  /** false = la guía de bienvenida aún no se ha visto */
  guideSeen: boolean;
  dismissGuide: () => void;
}

// localStorage solo existe en web; en native el persist queda en memoria.
const persister = Platform.OS === "web" ? createJSONStorage(() => localStorage) : createJSONStorage(() => undefined as never);

/** Estado de UI no-datos: guarda si el usuario ya vio la guía de bienvenida
 *  para no mostrarla cada vez (persistido localmente). */
export const useUiStore = create<UiState>()(
  persist(
    (set) => ({
      guideSeen: false,
      dismissGuide: () => set({ guideSeen: true }),
    }),
    {
      name: "compuzells-ui",
      storage: persister,
      partialize: (s) => ({ guideSeen: s.guideSeen }),
    },
  ),
);
