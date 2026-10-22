/** Lo que se dibuja suelto en el lienzo: edificios, contenedores sin edificio y equipos sin caja. */
interface Pieza { x: number; y: number; buildingId?: string; containerId?: string }
interface Piezas<B extends Pieza, C extends Pieza, D extends Pieza> {
  buildings?: Record<string, B>;
  containers?: Record<string, C>;
  devices?: Record<string, D>;
}

const suelta = (p: Pieza) => !p.buildingId && !p.containerId;

/**
 * El lienzo empieza en (0, 0) y solo crece a la derecha y hacia abajo: lo que
 * quedó a la izquierda o arriba no se alcanza ni desplazando ni con Ajustar.
 * Recorre todo lo suelto junto, sin deformar el acomodo, hasta que nada quede
 * en negativo. Lo anidado fluye dentro de su caja y no se toca.
 */
export function alLienzoVisible<B extends Pieza, C extends Pieza, D extends Pieza, T extends Piezas<B, C, D>>(datos: T): { datos: T; recuperados: number } {
  const sueltas = [...Object.values(datos.buildings ?? {}), ...Object.values(datos.containers ?? {}), ...Object.values(datos.devices ?? {})]
    .filter(suelta);
  const recuperados = sueltas.filter(p => p.x < 0 || p.y < 0).length;
  if (!recuperados) return { datos, recuperados };
  const dx = Math.max(0, -Math.min(...sueltas.map(p => p.x)));
  const dy = Math.max(0, -Math.min(...sueltas.map(p => p.y)));
  const movido = { ...datos };
  for (const clave of ["buildings", "containers", "devices"] as const) {
    const registro = datos[clave] as Record<string, Pieza> | undefined;
    if (registro) (movido as Piezas<Pieza, Pieza, Pieza>)[clave] = Object.fromEntries(Object.entries(registro)
      .map(([id, p]) => [id, suelta(p) ? { ...p, x: p.x + dx, y: p.y + dy } : p]));
  }
  return { datos: movido, recuperados };
}
