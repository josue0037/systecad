// Botón atrás del teléfono / del navegador dentro de la beta.
//
// La beta es una sola página: sin esto, "atrás" salía de Systecad (a la página
// de entrada o a la anterior). Ahora se deja una entrada de historial de
// guarda; al tocar atrás se cierra lo que esté abierto (una ventana, el panel
// de detalles), se regresa a la vista anterior o a Lienzo, y solo en el inicio
// se avisa que otro atrás sale.
import { useEffect, useRef } from "react";

const GUARDA = { systecad: "atras" };

/**
 * Cierra la ventana o el panel que esté encima, si hay. Las ventanas
 * (Modal de react-native-web) se cierran con Esc igual que con su botón ✕;
 * el panel de detalles y el de recomendaciones del escritorio también.
 */
export function cerrarLoAbierto(): boolean {
  if (typeof document === "undefined") return false;
  if (document.querySelector('[aria-modal="true"]')) {
    document.dispatchEvent(new KeyboardEvent("keyup", { key: "Escape", bubbles: true }));
    return true;
  }
  if (document.querySelector('[data-testid="detalle-equipo"], [data-testid="recomendaciones"]')) {
    document.dispatchEvent(new KeyboardEvent("keydown", { key: "Escape", bubbles: true }));
    return true;
  }
  return false;
}

/**
 * `regresar` hace un paso atrás dentro de la app y dice si hizo algo; si no
 * (ya está en el inicio), se llama `enInicio` y el siguiente atrás sale.
 */
export function useBotonAtras(regresar: () => boolean, enInicio: () => void) {
  const r = useRef(regresar), i = useRef(enInicio);
  r.current = regresar; i.current = enInicio;
  useEffect(() => {
    if (typeof window === "undefined" || typeof history === "undefined" || !window.addEventListener) return;
    const poner = () => { try { history.pushState(GUARDA, ""); } catch { /* sin historial */ } };
    if ((history.state as { systecad?: string } | null)?.systecad !== GUARDA.systecad) poner();
    let rearmar: ReturnType<typeof setTimeout> | null = null;
    const alAtras = () => {
      if (rearmar) { clearTimeout(rearmar); rearmar = null; }
      let hecho = false;
      try { hecho = cerrarLoAbierto() || r.current(); } catch { hecho = true; }
      if (hecho) { poner(); return; }
      // en el inicio: se avisa, y si en unos segundos no tocan atrás otra vez, la guarda vuelve
      i.current();
      rearmar = setTimeout(() => { rearmar = null; poner(); }, 4000);
    };
    window.addEventListener("popstate", alAtras);
    return () => { window.removeEventListener("popstate", alAtras); if (rearmar) clearTimeout(rearmar); };
  }, []);
}
