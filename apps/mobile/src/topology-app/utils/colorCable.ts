import { COLORES_CABLE, colorMedio, medioCable, type FichaModelo } from "@compuzells/core";

type Puerto = FichaModelo["puertos"][number];
type ColorGuardado = { color?: string; colorManual?: boolean };

/** Colores de cable que se ven en sitio; "Otro" permite escribir uno distinto. */
export const MUESTRAS_CABLE: { nombre: string; hex: string }[] = [
  { nombre: "Rojo", hex: "#DC2626" },
  { nombre: "Negro", hex: "#111827" },
  { nombre: "Azul", hex: "#2563EB" },
  { nombre: "Gris", hex: "#9CA3AF" },
  { nombre: "Blanco", hex: "#F8FAFC" },
  { nombre: "Amarillo", hex: "#EAB308" },
  { nombre: "Verde", hex: "#16A34A" },
  { nombre: "Naranja", hex: "#EA580C" },
  { nombre: "Morado", hex: "#7C3AED" },
  { nombre: "Café", hex: "#92400E" },
  { nombre: "Rosa", hex: "#EC4899" },
];

export const esHex = (v: unknown): v is string => typeof v === "string" && /^#[0-9a-f]{6}$/i.test(v);

/** "#abc", "abc123" o "#ABC123" → "#ABC123"; lo que no sea un color hexadecimal, undefined. */
export function normalizarHex(texto: string): string | undefined {
  let t = texto.trim().replace(/^#/, "");
  if (/^[0-9a-f]{3}$/i.test(t)) t = t.split("").map((c) => c + c).join("");
  return /^[0-9a-f]{6}$/i.test(t) ? `#${t.toUpperCase()}` : undefined;
}

/** Color con que se dibuja un cable: el que eligió el técnico o, si no, el de su tipo. */
export function colorDeCable(c: ColorGuardado, pA?: Puerto, pB?: Puerto): string {
  if (c.colorManual && esHex(c.color)) return c.color;
  return pA && pB ? colorMedio(medioCable(pA, pB), pA.polaridad ?? pB.polaridad) : c.color || "#374151";
}

/** Nombre del color para mostrarlo ("Amarillo") o el código si no es una muestra. */
export const nombreColor = (hex: string) => MUESTRAS_CABLE.find((m) => m.hex.toLowerCase() === hex.toLowerCase())?.nombre ?? hex.toUpperCase();

/** Un conductor de CD con el color del polo contrario: solo informa, el técnico revisa en sitio. */
export function avisoPolaridad(c: ColorGuardado, pA?: Puerto, pB?: Puerto): string | undefined {
  if (!c.colorManual || !esHex(c.color) || !pA || !pB || medioCable(pA, pB) !== "cd") return undefined;
  const polaridad = pA.polaridad ?? pB.polaridad;
  const color = c.color.toUpperCase();
  if (polaridad === "+" && color === COLORES_CABLE.cdNegativo) return "El + va en cable negro: revisa en sitio que no esté invertido.";
  if (polaridad === "-" && color === COLORES_CABLE.cdPositivo) return "El − va en cable rojo: revisa en sitio que no esté invertido.";
  return undefined;
}
