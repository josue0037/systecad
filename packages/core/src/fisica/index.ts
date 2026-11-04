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
  'olt-deltastream-8p-ds-p7001-08': { anchoMm: 440, altoMm: 44, fondoMm: 260, unidadesRack: 1, cara: 'frente',
    fuente: 'TP-Link DS-P7001-08 Datasheet: 440 × 260 × 44 mm, 19" con orejas' },
  'odf-deslizable-1u-24': { anchoMm: 430, altoMm: 44, fondoMm: 357, unidadesRack: 1, cara: 'frente',
    fuente: 'SYSCOM LP-ODF-8002: 19", 1U, profundidad 357 mm (ancho del cuerpo aprox.)' },
  'olt-deltastream-4p-ds-p7001-04': { anchoMm: 440, altoMm: 44, fondoMm: 180, unidadesRack: 1, cara: 'frente',
    fuente: 'TP-Link DS-P7001-04 Datasheet: 440 × 180 × 44 mm, 19" con orejas' },
  'olt-deltastream-1p-ds-p7001-01': { anchoMm: 226, altoMm: 44, fondoMm: 124, unidadesRack: 1, cara: 'frente',
    fuente: 'TP-Link DS-P7001-01: 226 × 124 × 44 mm, orejas para 1U incluidas (SYSCOM dice 294 × 140 × 44 mm)' },
  'onu-xpon-ac1200-xc220g3': { anchoMm: 157.2, altoMm: 37, fondoMm: 112.4, cara: 'frente',
    fuente: 'TP-Link XC220-G3 Datasheet: 157.23 × 112.36 × 37 mm' },
  'onu-gpon-n300-xn020g3': { anchoMm: 181, altoMm: 36, fondoMm: 125, cara: 'frente',
    fuente: 'TP-Link XN020-G3v Datasheet: 181 × 125 × 36 mm' },
  'cierre-24f-16scapc-splitter-1x16': { anchoMm: 219, altoMm: 293, fondoMm: 84, cara: 'frente',
    fuente: 'FiberHome GFS-16G: 293 × 219 × 84 mm, montada en poste o pared' },
  'cierre-24f-8scapc-splitter-1x8': { anchoMm: 210, altoMm: 260, fondoMm: 90, cara: 'frente',
    fuente: 'SYSCOM LP-FAT08: 260 × 210 × 90 mm, montada en poste o pared' },
  'switch-8p-metalico-ls108g': { anchoMm: 158, altoMm: 25, fondoMm: 99.1, cara: 'frente',
    fuente: 'TP-Link LS108G Datasheet: 158 × 99.1 × 25 mm' },
  'ubiquiti-rocket-5ac-lite': { anchoMm: 84, altoMm: 162, fondoMm: 37, cara: 'frente',
    fuente: 'Ubiquiti Rocket5ac Datasheet: 162 × 84 × 37 mm, montado en vertical en la antena' },
  'antena-sectorial-am-5g19-120': { anchoMm: 135, altoMm: 700, fondoMm: 73, cara: 'frente',
    fuente: 'Ubiquiti airMAX Sector Datasheet, AM-5G19-120: 700 × 135 × 73 mm' },
  'cambium-epmp-3000l': { anchoMm: 84, altoMm: 223, fondoMm: 32, cara: 'frente',
    fuente: 'Cambium ePMP 3000L FSR Data Sheet: 84 × 223 × 32 mm sin soporte' },
  'cambium-epmp-force-4600c': { anchoMm: 125, altoMm: 256, fondoMm: 47, cara: 'frente',
    fuente: 'Cambium Force 4600 Series Data Sheet: 256 × 125 × 47 mm (columna compartida con el Force 4625)' },
  'antena-plato-25dbi-c060900d021a': { anchoMm: 525, altoMm: 590, fondoMm: 280, cara: 'plato',
    fuente: 'Cambium ePMP 6 GHz 2x2 Dish Data Sheet: 590 × 525 × 280 mm, 5.5 kg' },
  'ubiquiti-litebeam-5ac-gen2': { anchoMm: 272, altoMm: 358, fondoMm: 272.5, cara: 'plato',
    fuente: 'Ubiquiti LiteBeam 5AC Gen2 Datasheet: 358 × 271.95 × 272.5 mm' },
  'ubiquiti-liteap-ac-120': { anchoMm: 78.7, altoMm: 452.3, fondoMm: 54.4, cara: 'frente',
    fuente: 'Ubiquiti LiteBeam Datasheet, LBE-5AC-16-120: 452.3 × 78.7 × 54.4 mm' },
  'ubiquiti-uap-ac-lr': { anchoMm: 175.7, altoMm: 43.2, fondoMm: 175.7, cara: 'frente',
    fuente: 'Ubiquiti UniFi AC APs Datasheet, UAP-AC-LR: 175.7 × 175.7 × 43.2 mm' },
  'mikrotik-hap-lite-rb941-2nd': { anchoMm: 113, altoMm: 28, fondoMm: 89, cara: 'frente',
    fuente: 'MikroTik hAP lite RB941-2nD: 113 × 89 × 28 mm' },
  'mikrotik-ccr2116-12g-4s': { anchoMm: 443, altoMm: 44, fondoMm: 199, unidadesRack: 1, cara: 'frente',
    fuente: 'MikroTik CCR2116-12G-4S+: 443 × 199 × 44 mm, 1U' },
  'ruijie-rg-eg1510xs-sdwan': { anchoMm: 202, altoMm: 28, fondoMm: 108, cara: 'frente',
    fuente: 'Ruijie RG-EG209GS Datasheet: 202 × 108 × 28 mm' },
  'switch-16p-tl-sg1016d': { anchoMm: 294, altoMm: 44, fondoMm: 140, cara: 'frente',
    fuente: 'TP-Link TL-SG1016D Datasheet: 294 × 140 × 44 mm' },
  'panel-epcom-150w-epl15012': { anchoMm: 670, altoMm: 1480, fondoMm: 30, cara: 'frente',
    fuente: 'EPCOM Power Line 150 W: 1480 × 670 × 30 mm' },
  'panel-flexible-520w-epl52072m10': { anchoMm: 1185, altoMm: 2246, fondoMm: 2.5, cara: 'frente',
    fuente: 'EPCOM EPL Series flexible 515–530 W: 2246 × 1185 × 2.5 mm' },
  'panel-longi-hi-mo-x10-645w-bifacial': { anchoMm: 1134, altoMm: 2382, fondoMm: 30, cara: 'frente',
    fuente: 'LONGi LR8-66HVD 640~665M: 2382 × 1134 × 30 mm' },
  'panel-topcon-bifacial-620w': { anchoMm: 1134, altoMm: 2382, fondoMm: 30, cara: 'frente',
    fuente: 'ET Solar ET-NR66TBH605~625GL: 2382 × 1134 × 30 mm' },
  'panel-bifacial-tipo-n-710w': { anchoMm: 1303, altoMm: 2384, fondoMm: 33, cara: 'frente',
    fuente: 'Leapton LP210*210-M-66-NB: 2384 × 1303 × 33 mm' },
  'bateria-gel-opzv-12v-200ah-pg12200': { anchoMm: 520, altoMm: 223, fondoMm: 268, cara: 'frente',
    fuente: 'EPCOM PG12200: 520 × 268 × 223 mm, 72 kg' },
  'bateria-lifepo4-12v-200ah-li200a12cv': { anchoMm: 490, altoMm: 240, fondoMm: 171, cara: 'frente',
    fuente: 'EPCOM LI200A12C: 490 × 171 × 240 mm, 20 kg' },
  'mppt-30a-voc100-xtra3210n': { anchoMm: 230, altoMm: 165, fondoMm: 63, cara: 'superior',
    fuente: 'EPEVER XTRA-N, XTRA3210N: 230 × 165 × 63 mm' },
  'inversor-ipower-800w-ip100011': { anchoMm: 298.3, altoMm: 98.5, fondoMm: 231.5, cara: 'superior',
    fuente: 'EPEVER IPower IP1000-11: 298.3 × 231.5 × 98.5 mm' },
};

export type TipoEstructura = 'torre' | 'rack' | 'gabinete' | 'soporte' | 'zona';
/** Estructuras donde el equipo va en x/y sobre una placa o un bastidor. */
const enPlaca = (tipo: TipoEstructura) => tipo === 'gabinete' || tipo === 'soporte';
/** Id de la estructura "Sin contenedor": equipos flotando en fila, sin reglas de cupo. */
export const ZONA_SUELTOS = 'zona-sueltos';

export interface Estructura extends Medidas {
  id: string;
  tipo: TipoEstructura;
  modelo: string;
  nombre: string;
  /** Nombre corto para el rótulo bajo el dibujo. */
  rotulo: string;
  /** Rack: unidades útiles. */
  unidades?: number;
  /** Gabinete o soporte: margen de la placa interior respecto al borde. */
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
  'soporte-2p': { id: 'soporte-2p', tipo: 'soporte', modelo: 'Soporte a piso para 2 paneles', nombre: 'Soporte a piso para 2 paneles en vertical', rotulo: 'Soporte 2 paneles',
    anchoMm: 2400, altoMm: 2800, fondoMm: 1500, margenMm: 20,
    fuente: 'aprox.: dos módulos de 1134 × 2278 mm lado a lado, a ~0.5 m del piso' },
  // no es una estructura real: su ancho lo dan los equipos que flotan en ella
  [ZONA_SUELTOS]: { id: ZONA_SUELTOS, tipo: 'zona', modelo: 'Sin contenedor', nombre: 'Sin contenedor (flotando)', rotulo: 'Sin contenedor',
    anchoMm: 0, altoMm: 0, fondoMm: 0, fuente: 'equipos sin contenedor o que no caben en el suyo' },
};

/** Dónde va un equipo dentro de su estructura. */
export type Posicion =
  | { u: number }                    // rack: U más baja que ocupa (1 = abajo)
  | { alturaMm: number }             // torre: altura del centro del equipo sobre la base
  | { xMm: number; yMm: number };    // gabinete: esquina inferior izquierda sobre la placa

export interface Montaje {
  id: string; modeloId: string; estructuraId: string; posicion: Posicion;
  /** Nombre para el rótulo; si falta, el id. */
  nombre?: string;
  /** Medidas propias; si faltan, las de MEDIDAS_EQUIPO. */
  medidas?: MedidasEquipo;
  /** Flotando porque no cupo: el contenedor donde debería ir. */
  noCabeEn?: string;
}
export interface EstructuraEnSitio { id: string; estructura: string; xMm: number; nombre?: string }
export interface Escena { estructuras: EstructuraEnSitio[]; montajes: Montaje[] }

export interface CajaMm { x: number; y: number; ancho: number; alto: number }

export function medidasDe(montaje: Montaje): MedidasEquipo {
  const med = montaje.medidas ?? MEDIDAS_EQUIPO[montaje.modeloId];
  if (!med) throw new Error(`Sin medidas: ${montaje.modeloId}`);
  return med;
}

/** U que ocupa un equipo en el rack: las de sus orejas, o las que cubre su alto si va en charola. */
export const unidadesDe = (med: MedidasEquipo) => med.unidadesRack ?? Math.max(1, Math.ceil(med.altoMm / MM_POR_U));

/** CajaMm que ocupa el equipo, en mm, con y hacia arriba desde el suelo. */
export function cajaMontaje(escena: Escena, montaje: Montaje): CajaMm {
  const lugar = escena.estructuras.find(e => e.id === montaje.estructuraId);
  if (!lugar) throw new Error(`Estructura desconocida: ${montaje.estructuraId}`);
  const est = ESTRUCTURAS[lugar.estructura];
  if (!est) throw new Error(`Sin medidas: ${lugar.estructura}`);
  const med = medidasDe(montaje);
  const p = montaje.posicion;
  if (est.tipo === 'rack' && 'u' in p) {
    const base = (est.altoMm - (est.unidades ?? 0) * MM_POR_U) / 2;
    const riel = lugar.xMm + (est.anchoMm - ANCHO_RIEL_19_MM) / 2;
    const y = base + (p.u - 1) * MM_POR_U;
    if (med.unidadesRack) return { x: riel, y, ancho: ANCHO_RIEL_19_MM, alto: med.unidadesRack * MM_POR_U };
    // sin orejas va sobre una charola: ocupa sus U completas, pegado a la izquierda del riel
    return { x: riel + 15, y, ancho: Math.min(med.anchoMm, ANCHO_RIEL_19_MM - 30), alto: unidadesDe(med) * MM_POR_U };
  }
  if (est.tipo === 'torre' && 'alturaMm' in p)
    return { x: lugar.xMm + est.anchoMm / 2 - med.anchoMm / 2, y: p.alturaMm - med.altoMm / 2, ancho: med.anchoMm, alto: med.altoMm };
  if (est.tipo === 'zona' && 'xMm' in p) return { x: lugar.xMm + p.xMm, y: p.yMm, ancho: med.anchoMm, alto: med.altoMm };
  if (enPlaca(est.tipo) && 'xMm' in p) {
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
    if (est.tipo === 'zona') continue;
    const margen = est.margenMm ?? 0;
    const interior: CajaMm = enPlaca(est.tipo)
      ? { x: lugar.xMm + margen, y: margen, ancho: est.anchoMm - 2 * margen, alto: est.altoMm - 2 * margen }
      : est.tipo === 'rack'
        ? { x: lugar.xMm, y: (est.altoMm - (est.unidades ?? 0) * MM_POR_U) / 2, ancho: est.anchoMm, alto: (est.unidades ?? 0) * MM_POR_U }
        : { x: -Infinity, y: 0, ancho: Infinity, alto: est.altoMm + medidasDe(m).altoMm / 2 };
    const fuera = c.x < interior.x - 0.01 || c.y < interior.y - 0.01
      || c.x + c.ancho > interior.x + interior.ancho + 0.01 || c.y + c.alto > interior.y + interior.alto + 0.01;
    if (fuera) hallazgos.push({ nivel: 'BLOQUEO', codigo: 'NO_CABE', montajes: [m.id],
      mensaje: `${m.nombre ?? m.id} no cabe en ${lugar.nombre ?? est.nombre}` });
  }
  for (let i = 0; i < cajas.length; i++) for (let j = i + 1; j < cajas.length; j++) {
    const a = cajas[i], b = cajas[j];
    if (a.m.estructuraId === b.m.estructuraId && a.m.estructuraId !== ZONA_SUELTOS && encima(a.c, b.c))
      hallazgos.push({ nivel: 'BLOQUEO', codigo: 'ENCIMADOS', montajes: [a.m.id, b.m.id],
        mensaje: `${a.m.nombre ?? a.m.id} y ${b.m.nombre ?? b.m.id} ocupan el mismo lugar` });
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

// --- Escena armada desde el lienzo ---

/** Medidas aproximadas por tipo de equipo, para los que aún no tienen la de su hoja de datos.
 *  [ancho, alto, fondo] de la cara que se ve. */
const APROXIMADAS: Partial<Record<FichaModelo['vista'], [number, number, number, MedidasEquipo['cara']]>> = {
  'panel-fv': [1134, 2278, 35, 'frente'],
  'controlador-mppt': [240, 180, 70, 'superior'],
  bateria: [330, 220, 173, 'frente'],
  inversor: [250, 110, 60, 'superior'],
  cargador: [200, 100, 60, 'superior'],
  'radio-cpe': [300, 300, 150, 'plato'],
  'radio-base': [250, 420, 100, 'plato'],
  antena: [400, 700, 120, 'plato'],
  router: [200, 35, 120, 'frente'],
  switch: [250, 40, 150, 'frente'],
  'inyector-poe': [120, 30, 80, 'frente'],
  olt: [440, 44, 300, 'frente'],
  onu: [150, 35, 110, 'frente'],
  'modulo-sfp': [14, 9, 57, 'frente'],
  splitter: [120, 30, 100, 'frente'],
  cierre: [300, 120, 100, 'frente'],
  toma: [300, 50, 45, 'frente'],
  eliminador: [100, 45, 70, 'frente'],
  'inyector-fuente': [120, 50, 35, 'frente'],
  'convertidor-cd': [80, 60, 40, 'frente'],
  'linea-ca': [80, 80, 50, 'frente'],
  'linea-cd': [80, 80, 50, 'frente'],
  carga: [150, 60, 80, 'frente'],
};

/** Medidas del fabricante si las hay; si no, las aproximadas de su tipo, marcadas como "aprox.". */
export function medidasEquipo(modeloId: string, ficha?: FichaModelo): MedidasEquipo {
  const exactas = MEDIDAS_EQUIPO[modeloId];
  if (exactas) return exactas;
  const [anchoMm, altoMm, fondoMm, cara] = (ficha && APROXIMADAS[ficha.vista]) ?? [150, 60, 80, 'frente'];
  return { anchoMm, altoMm, fondoMm, cara, fuente: `aprox. para ${ficha?.vista ?? 'equipo'}: falta la hoja de datos` };
}

/** Estructura con que se dibuja cada tipo de contenedor del lienzo. Un tipo nuevo ("Otro") va como gabinete. */
export const ESTRUCTURA_POR_TIPO: Record<string, string> = { ct_torre: 'stz-45', ct_rack: 'eirl-5524', ct_gabinete: 'pst-5030-30a', ct_soporte: 'soporte-2p' };
export const estructuraPorTipo = (tipoContenedor: string) => ESTRUCTURA_POR_TIPO[tipoContenedor] ?? 'pst-5030-30a';

/** Primer lugar libre para un equipo: en el rack la U más alta, en la torre lo más arriba, en el gabinete
 *  de arriba a la izquierda. Devuelve null si ya no cabe. */
export function acomodar(estructura: string, ocupados: Omit<Montaje, 'estructuraId'>[], nuevo: { modeloId: string; medidas: MedidasEquipo }): Posicion | null {
  const est = ESTRUCTURAS[estructura];
  if (!est) return null;
  const base: Escena = { estructuras: [{ id: 'e', estructura, xMm: 0 }], montajes: ocupados.map(m => ({ ...m, estructuraId: 'e' })) };
  const med = nuevo.medidas;
  const cabe = (posicion: Posicion) => {
    const prueba: Montaje = { id: '\u0000nuevo', modeloId: nuevo.modeloId, medidas: med, estructuraId: 'e', posicion };
    return !validarMontajes({ ...base, montajes: [...base.montajes, prueba] }).some(h => h.montajes.includes(prueba.id));
  };
  const candidatos: Posicion[] = [];
  if (est.tipo === 'rack') {
    for (let u = (est.unidades ?? 0) - unidadesDe(med) + 1; u >= 1; u--) candidatos.push({ u });
  } else if (est.tipo === 'torre') {
    for (let centro = est.altoMm - 220; centro - med.altoMm / 2 >= 0; centro -= 20) candidatos.push({ alturaMm: centro });
  } else {
    const m = est.margenMm ?? 0, anchoPlaca = est.anchoMm - 2 * m, altoPlaca = est.altoMm - 2 * m;
    for (let y = altoPlaca - med.altoMm - 10; y >= 0; y -= 10)
      for (let x = 10; x + med.anchoMm <= anchoPlaca; x += 10) candidatos.push({ xMm: x, yMm: y });
  }
  return candidatos.find(cabe) ?? null;
}

export interface LugarLienzo { id: string; estructura: string; nombre: string }
/** `lugarId` null: el equipo no está en ningún contenedor y va a la zona "Sin contenedor". */
export interface EquipoLienzo { id: string; modeloId: string; lugarId: string | null; nombre: string; medidas: MedidasEquipo; posicion?: Posicion }

/** Separación entre estructuras: deja sitio a los rótulos que van a la derecha de cada una. */
const SEPARACION_ESTRUCTURAS_MM = 1300;
/** Separación entre equipos que flotan en fila. */
const SEPARACION_SUELTOS_MM = 150;

/**
 * El sitio a escala a partir del lienzo: cada contenedor es una estructura, lado a lado en el orden dado,
 * y cada equipo va donde se acomodó. Los que no tienen lugar guardado se acomodan solos. Los que no tienen
 * contenedor, o ya no caben en el suyo (`sinLugar`), flotan en fila en la zona "Sin contenedor", al final,
 * para que sus cables no se pierdan.
 */
export function armarEscena(lugares: LugarLienzo[], equipos: EquipoLienzo[]): { escena: Escena; sinLugar: EquipoLienzo[]; acomodados: Map<string, Posicion> } {
  const estructuras: EstructuraEnSitio[] = [];
  let x = 0;
  for (const l of lugares) {
    const est = ESTRUCTURAS[l.estructura];
    if (!est || est.tipo === 'zona') continue;
    estructuras.push({ id: l.id, estructura: l.estructura, xMm: x, nombre: l.nombre });
    x += est.anchoMm + SEPARACION_ESTRUCTURAS_MM;
  }
  const montajes: Montaje[] = [];
  const sinLugar: EquipoLienzo[] = [];
  const acomodados = new Map<string, Posicion>();
  const como = (e: EquipoLienzo, estructuraId: string, posicion: Posicion): Montaje =>
    ({ id: e.id, modeloId: e.modeloId, estructuraId, posicion, nombre: e.nombre, medidas: e.medidas });
  const valida = (tipo: TipoEstructura, p: Posicion) => tipo === 'rack' ? 'u' in p : tipo === 'torre' ? 'alturaMm' in p : 'xMm' in p;
  const pendientes: EquipoLienzo[] = [];
  const sueltos: EquipoLienzo[] = [];
  for (const e of equipos) {
    const lugar = e.lugarId ? estructuras.find(s => s.id === e.lugarId) : undefined;
    if (!lugar) { sueltos.push(e); continue; }
    if (e.posicion && valida(ESTRUCTURAS[lugar.estructura].tipo, e.posicion)) montajes.push(como(e, lugar.id, e.posicion));
    else pendientes.push(e);
  }
  for (const e of pendientes) {
    const lugar = estructuras.find(s => s.id === e.lugarId)!;
    const posicion = acomodar(lugar.estructura, montajes.filter(m => m.estructuraId === e.lugarId), e);
    if (!posicion) { sinLugar.push(e); continue; }
    acomodados.set(e.id, posicion);
    montajes.push(como(e, lugar.id, posicion));
  }
  const flotan = [...sinLugar, ...sueltos];
  if (flotan.length) {
    estructuras.push({ id: ZONA_SUELTOS, estructura: ZONA_SUELTOS, xMm: x, nombre: 'Sin contenedor' });
    let avance = 0;
    for (const e of flotan) {
      montajes.push({ ...como(e, ZONA_SUELTOS, { xMm: avance, yMm: 0 }), ...(sinLugar.includes(e) && e.lugarId ? { noCabeEn: e.lugarId } : {}) });
      avance += e.medidas.anchoMm + SEPARACION_SUELTOS_MM;
    }
  }
  return { escena: { estructuras, montajes }, sinLugar, acomodados };
}

// --- Mover un equipo dentro de su estructura ---

/** Paso de las flechas: 1 U en rack, 100 mm en torre y 20 mm en placa. */
export interface Paso { dx: number; dy: number }

export type ResultadoMover =
  | { tipo: 'movido'; posiciones: Record<string, Posicion> }
  | { tipo: 'intercambio'; con: string; posiciones: Record<string, Posicion> }
  /** El paso lo dejaría fuera de su estructura: no se mueve y se pregunta si se saca del contenedor. */
  | { tipo: 'saldria' }
  | { tipo: 'bloqueado'; mensaje: string };

const desplazar = (p: Posicion, paso: Paso): Posicion =>
  'u' in p ? { u: p.u + paso.dy } : 'alturaMm' in p ? { alturaMm: p.alturaMm + paso.dy * 100 } : { xMm: p.xMm + paso.dx * 20, yMm: p.yMm + paso.dy * 20 };

/**
 * Mueve un paso un equipo de su estructura sin dejar nunca un estado inválido:
 * si toca a otro equipo intercambian lugares, si se saldría no se mueve (`saldria`).
 * `posiciones` trae el lugar nuevo de los equipos que cambian.
 */
export function moverMontaje(escena: Escena, id: string, paso: Paso): ResultadoMover {
  const a = escena.montajes.find(m => m.id === id);
  if (!a) return { tipo: 'bloqueado', mensaje: 'Ese equipo ya no está en la vista.' };
  const nombre = (m: Montaje) => m.nombre ?? m.id;
  const con = (cambios: Record<string, Posicion>): Escena =>
    ({ ...escena, montajes: escena.montajes.map(m => cambios[m.id] ? { ...m, posicion: cambios[m.id] } : m) });
  const fallas = (e: Escena, ids: string[]) => validarMontajes(e).filter(h => h.montajes.some(m => ids.includes(m)));
  const antes = fallas(escena, [id]);
  const nueva = desplazar(a.posicion, paso);
  const despues = fallas(con({ [id]: nueva }), [id]);
  // solo se pregunta si estaba dentro: un equipo que ya estaba fuera puede volver a acomodarse
  if (despues.some(h => h.codigo === 'NO_CABE') && !antes.some(h => h.codigo === 'NO_CABE')) return { tipo: 'saldria' };
  const choque = despues.find(h => h.codigo === 'ENCIMADOS' && !antes.some(p => p.codigo === 'ENCIMADOS' && p.montajes.join() === h.montajes.join()));
  if (!choque) return { tipo: 'movido', posiciones: { [id]: nueva } };

  const b = escena.montajes.find(m => m.id === choque.montajes.find(x => x !== id))!;
  const lugar = escena.estructuras.find(e => e.id === a.estructuraId)!;
  const est = ESTRUCTURAS[lugar.estructura];
  const opciones: Record<string, Posicion>[] = [];
  const pa = a.posicion, pb = b.posicion;
  if ('u' in pa && 'u' in pb) {
    // los dos conservan el tramo de U que ocupaban juntos; solo se invierte el orden
    const ua = unidadesDe(medidasDe(a)), ub = unidadesDe(medidasDe(b));
    const base = Math.min(pa.u, pb.u);
    opciones.push(pa.u < pb.u ? { [b.id]: { u: base }, [a.id]: { u: base + ub } } : { [a.id]: { u: base }, [b.id]: { u: base + ua } });
  } else if ('alturaMm' in pa && 'alturaMm' in pb) {
    const ha = medidasDe(a).altoMm, hb = medidasDe(b).altoMm;
    const baseA = pa.alturaMm - ha / 2, baseB = pb.alturaMm - hb / 2;
    const base = Math.min(baseA, baseB);
    const hueco = Math.max(0, Math.max(baseA + ha, baseB + hb) - base - ha - hb);
    opciones.push(baseA < baseB
      ? { [b.id]: { alturaMm: base + hb / 2 }, [a.id]: { alturaMm: base + hb + hueco + ha / 2 } }
      : { [a.id]: { alturaMm: base + ha / 2 }, [b.id]: { alturaMm: base + ha + hueco + hb / 2 } });
  } else if ('xMm' in pa && 'xMm' in pb) {
    opciones.push({ [a.id]: pb, [b.id]: pa });
    // con medidas distintas, por el centro
    const ma = medidasDe(a), mb = medidasDe(b);
    const centro = (p: { xMm: number; yMm: number }, de: MedidasEquipo, para: MedidasEquipo) =>
      ({ xMm: p.xMm + de.anchoMm / 2 - para.anchoMm / 2, yMm: p.yMm + de.altoMm / 2 - para.altoMm / 2 });
    opciones.push({ [a.id]: centro(pb, mb, ma), [b.id]: centro(pa, ma, mb) });
  }
  const buena = opciones.find(o => fallas(con(o), [a.id, b.id]).length === 0);
  if (buena) return { tipo: 'intercambio', con: b.id, posiciones: buena };
  return { tipo: 'bloqueado', mensaje: `No se pueden intercambiar: ${nombre(a)} no cabe en el lugar de ${nombre(b)} en ${lugar.nombre ?? est.nombre}.` };
}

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
  const med = medidasDe(montaje);
  if (!med.unidadesRack) {
    // en charola de rack la caja abarca U completas: el cuerpo se asienta abajo
    return { ...caja, alto: Math.min(caja.alto, med.altoMm) };
  }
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
  // en la zona flotante los equipos van en fila sobre el suelo: el cable corre a ras de suelo
  if (a.estructuraId === b.estructuraId && a.estructuraId !== ZONA_SUELTOS) {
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
