import type { Pendiente } from "./api";
import type { ModeloBeta } from "./catalogo";

export interface Insignia { texto: string; color: string; fondo: string }

/** Cómo se muestra el estado de una ficha, incluida una decisión que aún no se publica. */
export function insignia(modelo: ModeloBeta, pendiente?: Pendiente): Insignia {
  if (pendiente && modelo.fichaEstado === "EN_REVISION") {
    return pendiente.decision === "VALIDAR"
      ? { texto: `Validación pendiente de publicar (${pendiente.nombre})`, color: "#065F46", fondo: "#ECFDF5" }
      : { texto: `Rechazo pendiente de publicar (${pendiente.nombre})`, color: "#92400E", fondo: "#FFFBEB" };
  }
  switch (modelo.fichaEstado) {
    case "VALIDADA": return { texto: modelo.validadoPor ? `Validada por ${modelo.validadoPor}` : "Validada", color: "#065F46", fondo: "#D1FAE5" };
    case "RECHAZADA": return { texto: "Rechazada", color: "#991B1B", fondo: "#FEE2E2" };
    default: return { texto: "En revisión", color: "#1E40AF", fondo: "#DBEAFE" };
  }
}
