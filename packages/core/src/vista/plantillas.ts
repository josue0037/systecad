import type { FichaModelo } from '../ficha';

// Plantillas de vista 2D: a partir de los datos de la ficha calculan dónde va
// cada borne, puerto, LED y botón del frente del equipo. Una plantilla por
// familia de `vista`; ningún modelo tiene código propio.

type Puerto = FichaModelo['puertos'][number];
export type PlantillaVista = 'controlador-mppt' | 'router';
export type FormaPuerto = 'borne' | 'rj45' | 'sfp' | 'jack' | 'mc4' | 'rpsma' | 'ac' | 'optico';

export interface Punto { x: number; y: number }
export interface PuertoDibujo {
  id: string;
  forma: FormaPuerto;
  x: number; y: number; ancho: number; alto: number;
  ancla: Punto;
  etiqueta: string;
  polaridad?: '+' | '-';
  poe?: 'in' | 'out';
}
export interface PlanoVista {
  plantilla: PlantillaVista;
  ancho: number; alto: number;
  /** Carcasa del equipo (sin la bornera externa). */
  carcasa: { x: number; y: number; ancho: number; alto: number };
  pantalla?: { x: number; y: number; ancho: number; alto: number };
  modulo?: { x: number; y: number; ancho: number; alto: number };
  franja?: { y: number; alto: number };
  bornera?: { y: number; alto: number; division?: number };
  leds: { id: string; nombre: string; x: number; y: number }[];
  botones: { etiqueta: string; x: number; y: number }[];
  grupos: { etiqueta: string; x: number; y: number }[];
  puertos: PuertoDibujo[];
}

const FORMA: Record<Puerto['conector']['familia'], FormaPuerto> = {
  TERMINAL: 'borne', RJ45: 'rj45', SFP: 'sfp', 'DC-JACK': 'jack', MC4: 'mc4',
  'RP-SMA': 'rpsma', N: 'rpsma', AC: 'ac', SC: 'optico', LC: 'optico',
};
const TAMANO: Record<FormaPuerto, { ancho: number; alto: number }> = {
  borne: { ancho: 18, alto: 18 }, rj45: { ancho: 26, alto: 22 }, sfp: { ancho: 34, alto: 22 },
  jack: { ancho: 20, alto: 20 }, mc4: { ancho: 16, alto: 22 }, rpsma: { ancho: 16, alto: 16 },
  ac: { ancho: 26, alto: 22 }, optico: { ancho: 18, alto: 22 },
};

/** Texto corto para rótulos: quita paréntesis, explicaciones y la polaridad. */
export function rotuloCorto(texto: string, max = 10): string {
  const limpio = texto.split(/[(:]/)[0].replace(/\s*[+−-]\s*$/, '').trim();
  return limpio.length > max ? `${limpio.slice(0, max - 1)}…` : limpio;
}

function puertoEn(p: Puerto, x: number, y: number, etiqueta: string): PuertoDibujo {
  const forma = FORMA[p.conector.familia];
  const { ancho, alto } = TAMANO[forma];
  return {
    id: p.id, forma, x, y, ancho, alto, etiqueta,
    ancla: { x: x + ancho / 2, y: y + alto / 2 },
    ...(p.polaridad ? { polaridad: p.polaridad } : {}),
    ...(p.tipo === 'poe-in' ? { poe: 'in' as const } : p.tipo === 'poe-out' ? { poe: 'out' as const } : {}),
  };
}

const ENERGIA = new Set(['FV', 'bateria', 'carga-cd', 'ac']);
const MPPT = { ancho: 220, aleta: 8, margen: 26, slotBorne: 33, slotAux: 46 };

/** Fila centrada: reparte `n` ranuras de `slot` px sobre `ancho`. */
function centros(n: number, slot: number, ancho: number, x0 = 0): number[] {
  const inicio = x0 + (ancho - n * slot) / 2 + slot / 2;
  return Array.from({ length: n }, (_, i) => inicio + i * slot);
}

function planoMppt(ficha: FichaModelo): PlanoVista {
  const { ancho, aleta, margen } = MPPT;
  const caja = { x: aleta + 6, ancho: ancho - 2 * (aleta + 6) };
  let y = 34;
  const pantalla = ficha.frente.pantalla ? { x: margen + 14, y: y + 10, ancho: ancho - 2 * margen - 28, alto: 46 } : undefined;
  if (pantalla) y = pantalla.y + pantalla.alto;
  const ledY = y + 16;
  const leds = centros(ficha.frente.leds.length, 46, ancho).map((x, i) => {
    const led = ficha.frente.leds[i];
    return { id: led.id, nombre: rotuloCorto(led.nombre, 8), x, y: ledY };
  });
  y = ledY + (leds.length ? 22 : 0);
  const botones = centros(ficha.frente.botones.length, 40, ancho).map((x, i) =>
    ({ etiqueta: rotuloCorto(ficha.frente.botones[i], 7), x, y: y + 10 }));
  if (botones.length) y += 30;
  const modulo = { x: margen, y: 34, ancho: ancho - 2 * margen, alto: y - 34 + 6 };
  const franja = { y: modulo.y + modulo.alto + 10, alto: 26 };
  const carcasa = { x: caja.x, y: 0, ancho: caja.ancho, alto: franja.y + franja.alto + 14 };

  const principales = ficha.puertos.filter(p => ENERGIA.has(p.tipo));
  const auxiliares = ficha.puertos.filter(p => !ENERGIA.has(p.tipo));
  const bornera = { y: carcasa.alto + 6, alto: 0, division: undefined as number | undefined };
  const slot = Math.min(MPPT.slotBorne, (ancho - 16) / Math.max(principales.length, 1));
  const filaY = bornera.y + 22;
  const puertos: PuertoDibujo[] = [];
  const grupos: PlanoVista['grupos'] = [];
  centros(principales.length, slot, ancho).forEach((cx, i) => {
    const p = principales[i];
    const dib = puertoEn(p, 0, filaY, p.id);
    puertos.push({ ...dib, x: cx - dib.ancho / 2, ancla: { x: cx, y: filaY + dib.alto / 2 } });
    const etiqueta = rotuloCorto(p.nombre, 6);
    const anterior = grupos[grupos.length - 1];
    if (anterior?.etiqueta === etiqueta) anterior.x = (anterior.x + cx) / 2;
    else grupos.push({ etiqueta, x: cx, y: bornera.y + 13 });
  });
  let alto = filaY + 40;
  if (auxiliares.length) {
    bornera.division = alto;
    const auxY = alto + 10;
    const slotAux = Math.min(MPPT.slotAux, (ancho - 16) / auxiliares.length);
    centros(auxiliares.length, slotAux, ancho).forEach((cx, i) => {
      const p = auxiliares[i];
      const dib = puertoEn(p, 0, auxY, rotuloCorto(p.nombre, 7));
      puertos.push({ ...dib, x: cx - dib.ancho / 2, ancla: { x: cx, y: auxY + dib.alto / 2 } });
    });
    alto = auxY + 22 + 18;
  }
  bornera.alto = alto - bornera.y;
  return {
    plantilla: 'controlador-mppt', ancho, alto: alto + 4, carcasa, pantalla, modulo, franja,
    bornera: { y: bornera.y, alto: bornera.alto, ...(bornera.division ? { division: bornera.division } : {}) },
    leds, botones, grupos, puertos,
  };
}

const ROUTER = { padding: 14, separacion: 8, filaY: 40, minimo: 220 };

function planoRouter(ficha: FichaModelo): PlanoVista {
  const { padding, separacion, filaY } = ROUTER;
  const puertos: PuertoDibujo[] = [];
  let x = padding;
  for (const p of ficha.puertos) {
    if (p.conector.familia === 'DC-JACK' && p.polaridad === '-') continue;
    const dib = puertoEn(p, x, filaY, p.conector.familia === 'DC-JACK' ? 'DC' : rotuloCorto(p.id, 6));
    puertos.push(dib);
    x += dib.ancho + separacion;
  }
  // El negativo del jack es el mismo conector: se ancla al borde derecho del jack.
  const jackNeg = ficha.puertos.find(p => p.conector.familia === 'DC-JACK' && p.polaridad === '-');
  const jack = puertos.find(p => p.forma === 'jack');
  if (jackNeg && jack) {
    puertos.push({ ...jack, id: jackNeg.id, polaridad: '-', ancla: { x: jack.ancla.x + 5, y: jack.ancla.y + 5 } });
    jack.ancla = { x: jack.ancla.x - 5, y: jack.ancla.y - 5 };
  }
  const ancho = Math.max(ROUTER.minimo, x - separacion + padding);
  const leds = ficha.frente.leds.map((led, i) =>
    ({ id: led.id, nombre: rotuloCorto(led.nombre, 8), x: ancho - padding - 6 - i * 42, y: 16 }));
  const alto = filaY + 22 + 34;
  // Botones de aguja en la franja inferior, alineados a la derecha.
  const botones = ficha.frente.botones.map((boton, i) =>
    ({ etiqueta: rotuloCorto(boton, 9), x: ancho - padding - 12 - i * 44, y: alto - 9 }));
  return {
    plantilla: 'router', ancho, alto, carcasa: { x: 0, y: 0, ancho, alto },
    leds, botones, grupos: [], puertos,
  };
}

const PLANTILLAS: Partial<Record<FichaModelo['vista'], (f: FichaModelo) => PlanoVista>> = {
  'controlador-mppt': planoMppt,
  router: planoRouter,
};

/** Plano de dibujo del equipo, o null si su familia aún no tiene plantilla. */
export function planoVista(ficha: FichaModelo): PlanoVista | null {
  return PLANTILLAS[ficha.vista]?.(ficha) ?? null;
}
