/** Cuánto detalle dibuja el lienzo según el zoom.
 *  - cerca: la ficha completa, como siempre.
 *  - medio: la ficha sigue dibujada y los cables llegan a su puerto; los rótulos y los cables
 *    mantienen su tamaño en pantalla y un toque en un puerto selecciona el equipo.
 *  - lejos: tarjeta simple del mismo tamaño que la ficha. */
export type NivelDetalle = "cerca" | "medio" | "lejos";

export const ZOOM_CERCA = 0.6;
/** Hasta dónde se ve el detalle: en el teléfono se aleja más porque la pantalla es chica. */
export const zoomMinimoDetalle = (telefono: boolean) => (telefono ? 0.2 : 0.3);

export function nivelDetalle(zoom: number, telefono: boolean): NivelDetalle {
  if (zoom >= ZOOM_CERCA - 1e-6) return "cerca";
  return zoom >= zoomMinimoDetalle(telefono) - 1e-6 ? "medio" : "lejos";
}

/** Factor para que un trazo de `base` px del lienzo mida al menos `minimo` px en pantalla. */
export const grosorEnPantalla = (base: number, zoom: number, minimo: number) => Math.max(base, minimo / zoom);
