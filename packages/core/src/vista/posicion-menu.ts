interface Punto { x: number; y: number }
interface Tamano { ancho: number; alto: number }

/** Coloca un menú junto al toque, dentro de la ventana incluso en sus bordes. */
export function posicionMenu(punto: Punto, ventana: Tamano, menu: Tamano): Punto {
  const margen = 8;
  const xMax = Math.max(margen, ventana.ancho - menu.ancho - margen);
  const yMax = Math.max(margen, ventana.alto - menu.alto - margen);
  return {
    x: Math.min(xMax, Math.max(margen, punto.x - menu.ancho / 2)),
    y: Math.min(yMax, Math.max(margen, punto.y - 20)),
  };
}
