// Vista física a escala real (prueba): medidas en mm de estructuras y equipos,
// dónde va montado cada equipo y la escala con que se dibuja en pantalla.

import type { FichaModelo } from '../ficha';

export const MM_POR_U = 44.45;
export const ANCHO_RIEL_19_MM = 482.6;
/** Un px CSS mide 1/96 de pulgada: la razón 1:N en pantalla supone ese tamaño. */
export const MM_POR_PX_PANTALLA = 25.4 / 96;

export interface Medidas {
  anchoMm: number;
  altoMm: number;
  fondoMm: number;
  /** De dónde salen las medidas; "aprox." cuando no vienen de la hoja del fabricante. */
  fuente: string;
}

export interface MedidasEquipo extends Medidas {
  /** Unidades de rack que ocupa con sus orejas; solo equipos de rack. */
  unidadesRack?: number;
  /** Qué cara se ve de frente: la de puertos (router) o la superior (inversor sobre la placa). */
  cara: 'frente' | 'superior' | 'plato';
}

/** Medidas de los equipos de la imagen de ejemplo. Ancho × alto es la cara que se ve. */
export const MEDIDAS_EQUIPO: Record<string, MedidasEquipo> = {
  'ubiquiti-powerbeam-m2-400': { anchoMm: 420, altoMm: 420, fondoMm: 289, cara: 'plato',
    fuente: 'techspecs.ui.com/uisp/wireless/pbe-m2-400: 420 × 420 × 289 mm' },
  'ubiquiti-litebeam-m5-23': { anchoMm: 267, altoMm: 362, fondoMm: 184, cara: 'plato',
    fuente: 'techspecs.ui.com/uisp/wireless/lbe-m5-23: 362 × 267 × 184 mm' },
  'mikrotik-rb4011igs-rm': { anchoMm: 228, altoMm: 30, fondoMm: 120, unidadesRack: 1, cara: 'frente',
    fuente: 'MikroTik RB4011iGS+RM: 228 × 120 × 30 mm, orejas para 1U incluidas' },
  'mikrotik-hex-s-rb760igs': { anchoMm: 113, altoMm: 28, fondoMm: 89, cara: 'frente',
    fuente: 'MikroTik hEX S RB760iGS: 113 × 89 × 28 mm' },
  'inversor-ipower-280w-ip35011': { anchoMm: 214, altoMm: 105.5, fondoMm: 57.7, cara: 'superior',
    fuente: 'EPEVER Datasheet IPower, IP350-11: 214 × 105.5 × 57.7 mm' },
};

export type TipoEstructura = 'torre' | 'rack' | 'gabinete';

export interface Estructura extends Medidas {
  id: string;
  tipo: TipoEstructura;
  modelo: string;
  nombre: string;
  /** Nombre corto para el rótulo bajo el dibujo. */
  rotulo: string;
  /** Rack: unidades útiles. */
  unidades?: number;
  /** Gabinete: margen de la placa interior respecto al borde. */
  margenMm?: number;
}

export const ESTRUCTURAS: Record<string, Estructura> = {
  'stz-45': { id: 'stz-45', tipo: 'torre', modelo: 'SYSCOM STZ-45', nombre: 'Torre STZ-45, 3 m × 45 cm', rotulo: 'Torre STZ-45',
    anchoMm: 450, altoMm: 3000, fondoMm: 450, fuente: 'SYSCOM STZ-45: tramo de 3 m × 45 cm' },
  'stz-30': { id: 'stz-30', tipo: 'torre', modelo: 'SYSCOM STZ-30', nombre: 'Tramo torre STZ-30, 3 m × 30 cm', rotulo: 'Tramo STZ-30',
    anchoMm: 300, altoMm: 3000, fondoMm: 300, fuente: 'SYSCOM STZ-30: tramo de 3 m × 30 cm' },
  'eirl-5524': { id: 'eirl-5524', tipo: 'rack', modelo: 'LinkedPRO EIRL-5524', nombre: 'Rack de 2 postes, 19 pulgadas, 24U', rotulo: 'Rack 19" 24U',
    anchoMm: 520, altoMm: 24 * MM_POR_U + 120, fondoMm: 400, unidades: 24,
    fuente: 'EIRL-5524: 19", 24U; alto total y postes aprox. (24 × 44.45 mm + base)' },
  'pst-5030-30a': { id: 'pst-5030-30a', tipo: 'gabinete', modelo: 'PRECISION PST-5030-30A', nombre: 'Gabinete acero IP66, 500 × 300 × 300 mm', rotulo: 'Gabinete IP66',
    anchoMm: 500, altoMm: 300, fondoMm: 300, margenMm: 20,
    fuente: 'PST-5030-30A: 500 × 300 × 300 mm, con placa trasera (orientación como en la imagen del encargado)' },
};

/** Dónde va un equipo dentro de su estructura. */
export type Posicion =
  | { u: number }                    // rack: U más baja que ocupa (1 = abajo)
  | { alturaMm: number }             // torre: altura del centro del equipo sobre la base
  | { xMm: number; yMm: number };    // gabinete: esquina inferior izquierda sobre la placa

export interface Montaje { id: string; modeloId: string; estructuraId: string; posicion: Posicion }
export interface EstructuraEnSitio { id: string; estructura: string; xMm: number }
export interface Escena { estructuras: EstructuraEnSitio[]; montajes: Montaje[] }

export interface CajaMm { x: number; y: number; ancho: number; alto: number }

/** CajaMm que ocupa el equipo, en mm, con y hacia arriba desde el suelo. */
export function cajaMontaje(escena: Escena, montaje: Montaje): CajaMm {
  const lugar = escena.estructuras.find(e => e.id === montaje.estructuraId);
  if (!lugar) throw new Error(`Estructura desconocida: ${montaje.estructuraId}`);
  const est = ESTRUCTURAS[lugar.estructura];
  const med = MEDIDAS_EQUIPO[montaje.modeloId];
  if (!est || !med) throw new Error(`Sin medidas: ${lugar.estructura} / ${montaje.modeloId}`);
  const p = montaje.posicion;
  if (est.tipo === 'rack' && 'u' in p) {
    const u = med.unidadesRack ?? Math.ceil(med.altoMm / MM_POR_U);
    const base = (est.altoMm - (est.unidades ?? 0) * MM_POR_U) / 2;
    return { x: lugar.xMm + (est.anchoMm - ANCHO_RIEL_19_MM) / 2, y: base + (p.u - 1) * MM_POR_U,
      ancho: ANCHO_RIEL_19_MM, alto: u * MM_POR_U };
  }
  if (est.tipo === 'torre' && 'alturaMm' in p)
    return { x: lugar.xMm + est.anchoMm / 2 - med.anchoMm / 2, y: p.alturaMm - med.altoMm / 2, ancho: med.anchoMm, alto: med.altoMm };
  if (est.tipo === 'gabinete' && 'xMm' in p) {
    const m = est.margenMm ?? 0;
    return { x: lugar.xMm + m + p.xMm, y: m + p.yMm, ancho: med.anchoMm, alto: med.altoMm };
  }
  throw new Error(`Posición no válida para ${est.tipo}: ${montaje.id}`);
}

const encima = (a: CajaMm, b: CajaMm) =>
  a.x < b.x + b.ancho - 0.01 && b.x < a.x + a.ancho - 0.01 && a.y < b.y + b.alto - 0.01 && b.y < a.y + a.alto - 0.01;

export interface HallazgoMontaje { nivel: 'BLOQUEO'; codigo: 'NO_CABE' | 'ENCIMADOS'; mensaje: string; montajes: string[] }

/** Revisa que cada equipo quepa en su estructura y que no se encime con otro. */
export function validarMontajes(escena: Escena): HallazgoMontaje[] {
  const hallazgos: HallazgoMontaje[] = [];
  const cajas = escena.montajes.map(m => ({ m, c: cajaMontaje(escena, m) }));
  for (const { m, c } of cajas) {
    const lugar = escena.estructuras.find(e => e.id === m.estructuraId)!;
    const est = ESTRUCTURAS[lugar.estructura];
    const margen = est.margenMm ?? 0;
    const interior: CajaMm = est.tipo === 'gabinete'
      ? { x: lugar.xMm + margen, y: margen, ancho: est.anchoMm - 2 * margen, alto: est.altoMm - 2 * margen }
      : est.tipo === 'rack'
        ? { x: lugar.xMm, y: (est.altoMm - (est.unidades ?? 0) * MM_POR_U) / 2, ancho: est.anchoMm, alto: (est.unidades ?? 0) * MM_POR_U }
        : { x: -Infinity, y: 0, ancho: Infinity, alto: est.altoMm + MEDIDAS_EQUIPO[m.modeloId].altoMm / 2 };
    const fuera = c.x < interior.x - 0.01 || c.y < interior.y - 0.01
      || c.x + c.ancho > interior.x + interior.ancho + 0.01 || c.y + c.alto > interior.y + interior.alto + 0.01;
    if (fuera) hallazgos.push({ nivel: 'BLOQUEO', codigo: 'NO_CABE', montajes: [m.id],
      mensaje: `${m.id} no cabe en ${est.nombre}` });
  }
  for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
    const a = cajas[i], b = cajas[j];
    if (a.m.estructuraId === b.m.estructuraId && encima(a.c, b.c))
      hallazgos.push({ nivel: 'BLOQUEO', codigo: 'ENCIMADOS', montajes: [a.m.id, b.m.id],
        mensaje: `${a.m.id} y ${b.m.id} ocupan el mismo lugar` });
  }
  return hallazgos;
}

/** Ancho y alto del sitio completo, en mm. */
export function limitesEscena(escena: Escena): { ancho: number; alto: number } {
  let ancho = 0, alto = 0;
  for (const e of escena.estructuras) {
    const est = ESTRUCTURAS[e.estructura];
    ancho = Math.max(ancho, e.xMm + est.anchoMm);
    alto = Math.max(alto, est.altoMm);
  }
  for (const m of escena.montajes) {
    const c = cajaMontaje(escena, m);
    ancho = Math.max(ancho, c.x + c.ancho);
    alto = Math.max(alto, c.y + c.alto);
  }
  return { ancho, alto };
}

const BARRAS_MM = [10, 20, 50, 100, 200, 250, 500, 1000, 2000, 5000];

/** Razón 1:N en pantalla y una barra de escala de largo "redondo" entre ~60 y ~160 px. */
export function escalaPantalla(pxPorMm: number): { razon: number; barraMm: number; barraPx: number } {
  const razon = 1 / (pxPorMm * MM_POR_PX_PANTALLA);
  const barraMm = BARRAS_MM.find(mm => mm * pxPorMm >= 60) ?? BARRAS_MM[BARRAS_MM.length - 1];
  return { razon, barraMm, barraPx: barraMm * pxPorMm };
}

export function textoMedida(mm: number): string {
  return mm >= 1000 ? `${+(mm / 1000).toFixed(2)} m` : mm >= 100 ? `${+(mm / 10).toFixed(1)} cm` : `${+mm.toFixed(1)} mm`;
}

/** El sitio de la imagen del encargado: dos torres, rack con tres RB4011 y gabinete con hEX S e inversor. */
export const ESCENA_IMAGEN_ENCARGADO: Escena = {
  estructuras: [
    { id: 'torre-45', estructura: 'stz-45', xMm: 0 },
    { id: 'torre-30', estructura: 'stz-30', xMm: 1500 },
    { id: 'rack', estructura: 'eirl-5524', xMm: 2900 },
    { id: 'gabinete', estructura: 'pst-5030-30a', xMm: 4300 },
  ],
  montajes: [
    { id: 'PowerBeam M2', modeloId: 'ubiquiti-powerbeam-m2-400', estructuraId: 'torre-45', posicion: { alturaMm: 2780 } },
    { id: 'LiteBeam M5', modeloId: 'ubiquiti-litebeam-m5-23', estructuraId: 'torre-30', posicion: { alturaMm: 2780 } },
    { id: 'RB4011 1', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 22 } },
    { id: 'RB4011 2', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 19 } },
    { id: 'RB4011 3', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 16 } },
    { id: 'hEX S', modeloId: 'mikrotik-hex-s-rb760igs', estructuraId: 'gabinete', posicion: { xMm: 20, yMm: 160 } },
    { id: 'Inversor IP350-11', modeloId: 'inversor-ipower-280w-ip35011', estructuraId: 'gabinete', posicion: { xMm: 200, yMm: 30 } },
  ],
};

// --- Puertos y cables en la vista física ---

export type CaraFisica = 'frente' | 'abajo' | 'arriba' | 'izq' | 'der';

/** Puerto dibujado en su lugar físico, en mm (x, y = esquina inferior izquierda). */
export interface PuertoFisico extends CajaMm {
  id: string;
  nombre: string;
  familia: FichaModelo['puertos'][number]['conector']['familia'];
  cara: CaraFisica;
  /** Solo RJ45 y SFP admiten cable en esta prueba: el sitio no trae fuentes ni baterías. */
  conectable: boolean;
}

/** Ancho × alto aproximado de cada conector visto de frente, en mm. */
const CONECTOR_MM: Partial<Record<PuertoFisico['familia'], [number, number]>> = {
  RJ45: [15.9, 13.5], SFP: [14, 9], 'DC-JACK': [9, 9], USB: [13, 6], TERMINAL: [10, 10], AC: [20, 14],
};
const SEPARACION_MM = 1.5;

/** Cuerpo del equipo sin orejas de rack, en mm. */
export function cuerpoMontaje(escena: Escena, montaje: Montaje): CajaMm {
  const caja = cajaMontaje(escena, montaje);
  const med = MEDIDAS_EQUIPO[montaje.modeloId];
  if (!med.unidadesRack) return caja;
  return { x: caja.x + (caja.ancho - med.anchoMm) / 2, y: caja.y + (caja.alto - med.altoMm) / 2, ancho: med.anchoMm, alto: med.altoMm };
}

/** Los puertos del frente van sobre la cara, alineados a la derecha como en el equipo;
 *  los de otras caras se muestran pegados al borde de ese lado. */
export function puertosFisicos(ficha: FichaModelo, cuerpo: CajaMm): PuertoFisico[] {
  const caras = ficha.frente.disposicion?.caras ?? [{ id: 'frente' as const, puertos: ficha.puertos.map(p => p.id) }];
  const resultado: PuertoFisico[] = [];
  for (const cara of caras) {
    const puertos = cara.puertos.map(id => ficha.puertos.find(p => p.id === id.split('|')[0])).filter(p => p !== undefined);
    const medidas = puertos.map(p => CONECTOR_MM[p.conector.familia] ?? [10, 10]);
    const largo = (i: number) => (cara.id === 'izq' || cara.id === 'der' ? medidas[i][1] : medidas[i][0]);
    const total = medidas.reduce((s, _, i) => s + largo(i), 0) + Math.max(0, puertos.length - 1) * SEPARACION_MM;
    let avance = cara.id === 'frente' ? cuerpo.x + cuerpo.ancho - total - 4
      : cara.id === 'izq' || cara.id === 'der' ? cuerpo.y + (cuerpo.alto - total) / 2 : cuerpo.x + (cuerpo.ancho - total) / 2;
    puertos.forEach((p, i) => {
      const [w, h] = medidas[i];
      const base = { id: p.id, nombre: p.nombre, familia: p.conector.familia, cara: cara.id,
        conectable: p.conector.familia === 'RJ45' || p.conector.familia === 'SFP' };
      if (cara.id === 'frente') resultado.push({ ...base, x: avance, y: cuerpo.y + (cuerpo.alto - Math.min(h, cuerpo.alto * 0.8)) / 2, ancho: w, alto: Math.min(h, cuerpo.alto * 0.8) });
      else if (cara.id === 'abajo') resultado.push({ ...base, x: avance, y: cuerpo.y - h, ancho: w, alto: h });
      else if (cara.id === 'arriba') resultado.push({ ...base, x: avance, y: cuerpo.y + cuerpo.alto, ancho: w, alto: h });
      else if (cara.id === 'izq') resultado.push({ ...base, x: cuerpo.x - w, y: avance, ancho: w, alto: h });
      else resultado.push({ ...base, x: cuerpo.x + cuerpo.ancho, y: avance, ancho: w, alto: h });
      avance += largo(i) + SEPARACION_MM;
    });
  }
  return resultado;
}

export interface ExtremoFisico { estructuraId: string; puerto: PuertoFisico }

/** Altura del primer carril de cables sobre el suelo y separación entre carriles. */
const CARRIL_SUELO_MM = 60, PASO_CARRIL_MM = 25, HOLGURA = 0.1;

const salida = (p: PuertoFisico): [number, number] => {
  const cx = p.x + p.ancho / 2, cy = p.y + p.alto / 2;
  return p.cara === 'abajo' ? [cx, p.y] : p.cara === 'arriba' ? [cx, p.y + p.alto]
    : p.cara === 'izq' ? [p.x, cy] : p.cara === 'der' ? [p.x + p.ancho, cy] : [cx, cy];
};

/** Recorrido del cable en mm: dentro de una misma estructura por el costado izquierdo; entre estructuras
 *  baja por la torre o el rack, corre a ras de suelo y sube. El largo lleva 10 % de holgura. */
export function rutaCable(escena: Escena, a: ExtremoFisico, b: ExtremoFisico, carril: number): { puntos: [number, number][]; largoMm: number } {
  const [ax, ay] = salida(a.puerto), [bx, by] = salida(b.puerto);
  let puntos: [number, number][];
  if (a.estructuraId === b.estructuraId) {
    const lugar = escena.estructuras.find(e => e.id === a.estructuraId)!;
    // por el costado izquierdo: el derecho lleva los rótulos de los equipos
    const lado = lugar.xMm - 30 - carril * 15;
    puntos = [[ax, ay], [lado, ay], [lado, by], [bx, by]];
  } else {
    const piso = CARRIL_SUELO_MM + carril * PASO_CARRIL_MM;
    puntos = [[ax, ay], [ax, piso], [bx, piso], [bx, by]];
  }
  let largo = 0;
  for (let i = 1; i < puntos.length; i++) largo += Math.abs(puntos[i][0] - puntos[i - 1][0]) + Math.abs(puntos[i][1] - puntos[i - 1][1]);
  return { puntos, largoMm: Math.ceil(largo * (1 + HOLGURA) / 100) * 100 };
}
