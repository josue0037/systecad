import { create } from "zustand";
import { createJSONStorage, persist } from "zustand/middleware";
import { Platform } from "react-native";

interface UiState {
  /** false = la guía de bienvenida aún no se ha visto */
  guideSeen: boolean;
  dismissGuide: () => void;
  /** true = en la beta marcaron "No volver a mostrar" en el tutorial de inicio */
  tutorialBetaVisto: boolean;
  ocultarTutorialBeta: () => void;
  /** última versión de Novedades que el técnico ya vio (null: ninguna) */
  novedadesVistas: string | null;
  marcarNovedades: (version: string) => void;
  /** fichas nuevas que el técnico ya vio: dejan de llevar "Nuevo" */
  fichasVistas: string[];
  marcarFichaVista: (id: string) => void;
  /** escritorio: la barra lateral de la beta va plegada (solo íconos) */
  barraPlegada: boolean;
  alternarBarra: () => void;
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
      tutorialBetaVisto: false,
      ocultarTutorialBeta: () => set({ tutorialBetaVisto: true }),
      novedadesVistas: null,
      marcarNovedades: (version) => set({ novedadesVistas: version }),
      fichasVistas: [],
      marcarFichaVista: (id) => set((s) => (s.fichasVistas.includes(id) ? s : { fichasVistas: [...s.fichasVistas, id] })),
      barraPlegada: false,
      alternarBarra: () => set((s) => ({ barraPlegada: !s.barraPlegada })),
    }),
    {
      name: "compuzells-ui",
      storage: persister,
      partialize: (s) => ({ guideSeen: s.guideSeen, tutorialBetaVisto: s.tutorialBetaVisto, novedadesVistas: s.novedadesVistas, fichasVistas: s.fichasVistas, barraPlegada: s.barraPlegada }),
    },
  ),
);

/** true si el modelo es nuevo en el catálogo y este técnico todavía no lo ha visto. */
export const useEsNueva = (modelo?: { id: string; nuevaDesde?: string }) =>
  useUiStore((s) => !!modelo?.nuevaDesde && !s.fichasVistas.includes(modelo.id));
