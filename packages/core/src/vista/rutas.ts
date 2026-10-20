// Cables "ordenados" en el lienzo: recorridos en ángulo recto con esquinas
// redondeadas, y cables que irían encimados se separan en carriles.

export interface PuntoRuta { x: number; y: number }
export interface Extremos { id: string; a: PuntoRuta; b: PuntoRuta }
export interface RutaOrtogonal { id: string; puntos: PuntoRuta[] }

/** Separación entre cables paralelos, en px del lienzo. */
export const SEPARACION_CARRIL = 8;
const RADIO = 8;

/** Si el tramo central va vertical (cable mayormente horizontal) o al revés. */
const horizontal = (e: Extremos) => Math.abs(e.b.x - e.a.x) >= Math.abs(e.b.y - e.a.y);

/** Recorrido A → codo → codo → B. El tramo central se recorre de carril en
 *  carril hasta no quedar encima de otro cable ya trazado con el que se cruza. */
export function rutasOrtogonales(cables: Extremos[]): RutaOrtogonal[] {
  const centrales: { h: boolean; m: number; desde: number; hasta: number }[] = [];
  return cables.map(e => {
    const h = horizontal(e);
    const base = h ? (e.a.x + e.b.x) / 2 : (e.a.y + e.b.y) / 2;
    const [desde, hasta] = h ? [Math.min(e.a.y, e.b.y), Math.max(e.a.y, e.b.y)] : [Math.min(e.a.x, e.b.x), Math.max(e.a.x, e.b.x)];
    let m = base;
    // prueba base, base+8, base−8, base+16… hasta hallar un carril libre
    for (let i = 1; i < 40; i++) {
      const choca = centrales.some(c => c.h === h && Math.abs(c.m - m) < SEPARACION_CARRIL - 0.5 && c.desde <= hasta && desde <= c.hasta);
      if (!choca) break;
      m = base + Math.ceil(i / 2) * SEPARACION_CARRIL * (i % 2 ? 1 : -1);
    }
    centrales.push({ h, m, desde, hasta });
    const puntos = h
      ? [e.a, { x: m, y: e.a.y }, { x: m, y: e.b.y }, e.b]
      : [e.a, { x: e.a.x, y: m }, { x: e.b.x, y: m }, e.b];
    return { id: e.id, puntos: sinRepetidos(puntos) };
  });
}

/** Quita puntos repetidos y codos que no doblan (tres puntos en línea). */
function sinRepetidos(puntos: PuntoRuta[]): PuntoRuta[] {
  const unicos = puntos.filter((p, i) => i === 0 || Math.hypot(p.x - puntos[i - 1].x, p.y - puntos[i - 1].y) > 0.5);
  return unicos.filter((p, i) => {
    if (i === 0 || i === unicos.length - 1) return true;
    const a = unicos[i - 1], b = unicos[i + 1];
    return !((Math.abs(a.x - p.x) < 0.5 && Math.abs(b.x - p.x) < 0.5) || (Math.abs(a.y - p.y) < 0.5 && Math.abs(b.y - p.y) < 0.5));
  });
}

/** Trazo SVG con esquinas redondeadas (el radio se achica en tramos cortos). */
export function trazoRuta(puntos: PuntoRuta[]): string {
  if (puntos.length < 2) return '';
  let d = `M ${puntos[0].x},${puntos[0].y}`;
  for (let i = 1; i < puntos.length - 1; i++) {
    const p = puntos[i], antes = puntos[i - 1], despues = puntos[i + 1];
    const r = Math.min(RADIO, Math.hypot(p.x - antes.x, p.y - antes.y) / 2, Math.hypot(despues.x - p.x, despues.y - p.y) / 2);
    const entrada = hacia(p, antes, r), salida = hacia(p, despues, r);
    d += ` L ${entrada.x},${entrada.y} Q ${p.x},${p.y} ${salida.x},${salida.y}`;
  }
  const fin = puntos[puntos.length - 1];
  return `${d} L ${fin.x},${fin.y}`;
}

const hacia = (desde: PuntoRuta, a: PuntoRuta, r: number): PuntoRuta => {
  const largo = Math.hypot(a.x - desde.x, a.y - desde.y) || 1;
  return { x: desde.x + (a.x - desde.x) / largo * r, y: desde.y + (a.y - desde.y) / largo * r };
};

/** Puntos cada `paso` px sobre el recorrido, para saber si un toque cae en el cable. */
export function muestrearRuta(puntos: PuntoRuta[], paso = 10): PuntoRuta[] {
  const salida: PuntoRuta[] = [puntos[0]];
  for (let i = 1; i < puntos.length; i++) {
    const a = puntos[i - 1], b = puntos[i];
    const n = Math.max(1, Math.ceil(Math.hypot(b.x - a.x, b.y - a.y) / paso));
    for (let j = 1; j <= n; j++) salida.push({ x: a.x + (b.x - a.x) * j / n, y: a.y + (b.y - a.y) * j / n });
  }
  return salida;
}
