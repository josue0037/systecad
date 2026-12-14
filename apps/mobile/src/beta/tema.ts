// Colores y botones de la beta en un solo lugar. Regla: un solo botón principal (azul, lleno) por barra;
// el resto con borde. Rojo solo para lo que borra o descarta.
import type { TextStyle, ViewStyle } from "react-native";

export const COLOR = {
  principal: "#1D4ED8",
  texto: "#111827",
  secundario: "#374151",
  tenue: "#6B7280",
  borde: "#E5E7EB",
  peligro: "#B91C1C",
  aviso: "#B45309",
  fondo: "#F8FAFC",
} as const;

/** Alto mínimo de un objetivo táctil. */
export const TOQUE = 44;

export type TipoBoton = "principal" | "secundario" | "peligro" | "aviso";

const base: ViewStyle = { flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, minHeight: TOQUE, minWidth: TOQUE, borderRadius: 8 };

export function estiloBoton(tipo: TipoBoton, compacto = false): ViewStyle {
  const relleno = { paddingHorizontal: compacto ? 8 : 12 };
  if (tipo === "principal") return { ...base, ...relleno, backgroundColor: COLOR.principal };
  const borde = tipo === "peligro" ? "#FCA5A5" : tipo === "aviso" ? "#FCD34D" : COLOR.borde;
  return { ...base, ...relleno, borderWidth: 1, borderColor: borde, backgroundColor: "#fff" };
}

/** Color del ícono y del texto de un botón. */
export const colorBoton = (tipo: TipoBoton) =>
  tipo === "principal" ? "#fff" : tipo === "peligro" ? COLOR.peligro : tipo === "aviso" ? COLOR.aviso : COLOR.secundario;

export const textoBoton = (tipo: TipoBoton): TextStyle => ({ color: colorBoton(tipo), fontWeight: "700" });
