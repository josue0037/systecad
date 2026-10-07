import type { FichaModelo } from '../ficha';

type Puerto = FichaModelo['puertos'][number];
export type PlantillaVista = FichaModelo['vista'];
export type FormaPuerto = 'borne' | 'rj45' | 'sfp' | 'jack' | 'mc4' | 'rpsma' | 'ac' | 'optico' | 'usb';
export type Cara = 'frente' | 'abajo' | 'arriba' | 'izq' | 'der';
export interface Punto { x: number; y: number }
export interface PuertoDibujo {
  id: string;
  cara: Cara;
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
  colorCarcasa: string;
  silueta?: NonNullable<NonNullable<FichaModelo['frente']['disposicion']>['silueta']>;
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
  'RP-SMA': 'rpsma', N: 'rpsma', AC: 'ac', SC: 'optico', LC: 'optico', USB: 'usb',
};
const TAMANO: Record<FormaPuerto, { ancho: number; alto: number }> = {
  borne: { ancho: 19, alto: 19 }, rj45: { ancho: 27, alto: 23 }, sfp: { ancho: 29, alto: 22 },
  jack: { ancho: 20, alto: 20 }, mc4: { ancho: 16, alto: 23 }, rpsma: { ancho: 17, alto: 17 },
  ac: { ancho: 28, alto: 23 }, optico: { ancho: 18, alto: 22 }, usb: { ancho: 20, alto: 12 },
};

export function rotuloCorto(texto: string, max = 10): string {
  const limpio = texto.split(/[(:]/)[0].replace(/\s*[+−-]\s*$/, '').trim();
  return limpio.length > max ? `${limpio.slice(0, max - 1)}…` : limpio;
}

const TAMANOS: Partial<Record<PlantillaVista, [number, number]>> = {
  'controlador-mppt': [270, 350], router: [300, 180], bateria: [265, 190],
  'panel-fv': [220, 330], 'radio-cpe': [270, 290], 'radio-base': [275, 310],
  inversor: [320, 190], cargador: [310, 180], 'inyector-poe': [270, 135],
};

function tamano(ficha: FichaModelo): [number, number] | null {
  const base = TAMANOS[ficha.vista];
  if (!base) return null;
  const silueta = ficha.frente.disposicion?.silueta;
  if (ficha.vista === 'router') {
    const frontales = ficha.frente.disposicion?.caras.find(c => c.id === 'frente')?.puertos.length ?? ficha.puertos.length;
    return [Math.max(300, Math.min(520, frontales * 38 + 36)), silueta === 'antenas' ? 250 : 180];
  }
  if (ficha.vista === 'radio-cpe' && silueta === 'plato') return [300, 290];
  return base;
}

function caraDe(ficha: FichaModelo): { id: Cara; puertos: string[] }[] {
  return ficha.frente.disposicion?.caras ?? [{ id: 'frente', puertos: ficha.puertos.map(p => p.id) }];
}

function posicion(cara: Cara, i: number, n: number, ancho: number, alto: number, vista: PlantillaVista): Punto {
  if (cara === 'izq' || cara === 'der') {
    const paso = Math.min(30, (alto - 60) / Math.max(n, 1));
    return { x: cara === 'izq' ? 20 : ancho - 20,
      y: cara === 'der' && vista === 'router' ? 58 + i * paso : (alto - (n - 1) * paso) / 2 + i * paso };
  }
  if (cara === 'arriba' && vista === 'bateria' && n > 1) {
    return { x: 42 + i * (ancho - 84) / (n - 1), y: 26 };
  }
  const paso = Math.min(vista === 'controlador-mppt' ? 30 : 38, (ancho - 34) / Math.max(n, 1));
  const x = ancho / 2 + (i - (n - 1) / 2) * paso;
  return { x, y: cara === 'arriba' ? 26 : cara === 'abajo' ? alto - 26 : vista === 'router' ? 103 : alto - 75 };
}

function crearPuerto(p: Puerto, cara: Cara, centro: Punto, desplazamiento = 0): PuertoDibujo {
  const forma = FORMA[p.conector.familia];
  const { ancho, alto } = TAMANO[forma];
  const x = centro.x - ancho / 2, y = centro.y - alto / 2;
  return {
    id: p.id, cara, forma, x, y, ancho, alto,
    ancla: { x: centro.x + desplazamiento, y: centro.y + desplazamiento },
    etiqueta: rotuloCorto(p.nombre, 8),
    ...(p.polaridad ? { polaridad: p.polaridad } : {}),
    ...(p.tipo === 'poe-in' ? { poe: 'in' as const } : p.tipo === 'poe-out' ? { poe: 'out' as const } : {}),
  };
}

/** La geometría sale de la familia y del orden físico declarado en la ficha. */
export function planoVista(ficha: FichaModelo): PlanoVista | null {
  const dimensiones = tamano(ficha);
  if (!dimensiones) return null;
  const [ancho, alto] = dimensiones;
  const puertosPorId = new Map(ficha.puertos.map(p => [p.id, p]));
  const puertos: PuertoDibujo[] = [];
  for (const cara of caraDe(ficha)) {
    cara.puertos.forEach((grupo, i) => {
      const centro = posicion(cara.id, i, cara.puertos.length, ancho, alto, ficha.vista);
      const ids = grupo.split('|');
      ids.forEach((id, j) => {
        const puerto = puertosPorId.get(id);
        if (puerto) puertos.push(crearPuerto(puerto, cara.id, centro, ids.length > 1 ? (j === 0 ? -4 : 4) : 0));
      });
    });
  }
  const ledPos = ficha.frente.disposicion?.leds?.posicion ?? 'fila';
  const leds = ficha.frente.leds.map((led, i) => ({
    id: led.id, nombre: rotuloCorto(led.nombre, 8),
    x: ledPos === 'columna-izq' ? (ficha.vista === 'radio-base' ? 89 : 53)
      : ledPos === 'arriba' ? (ficha.vista === 'router' ? 35 + i * 26 : ancho / 2 + (i - (ficha.frente.leds.length - 1) / 2) * 26)
        : ancho / 2 + (i - (ficha.frente.leds.length - 1) / 2) * 32,
    y: ledPos === 'columna-izq' ? 95 + i * 23 : ledPos === 'arriba' ? 55 : ficha.vista === 'controlador-mppt' ? 74 : 83,
  }));
  const botones = ficha.frente.botones.map((etiqueta, i) => ({
    etiqueta: etiqueta.length > 11 ? `${etiqueta.slice(0, 10)}…` : etiqueta,
    x: ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'caja' ? ancho - 20
      : ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'rack' ? 35 + i * 20
        : ancho / 2 + (i - (ficha.frente.botones.length - 1) / 2) * Math.min(42, (ancho - 35) / ficha.frente.botones.length),
    y: ficha.vista === 'controlador-mppt' ? 184
      : ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'caja' ? 125 + i * 30
        : ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'rack' ? 90 : alto - 65,
  }));
  const mppt = ficha.vista === 'controlador-mppt';
  const pantalla = ficha.frente.pantalla ? {
    x: mppt ? 92 : 60, y: mppt ? 80 : 70, ancho: mppt ? 136 : ancho - 120, alto: mppt ? 65 : 44,
  } : undefined;
  const carcasa = { x: 16, y: 16, ancho: ancho - 32, alto: alto - 32 };
  const grupos: PlanoVista['grupos'] = [];
  if (mppt) {
    for (const [nombre, prefijo] of [['PV', 'pv'], ['BAT', 'bat'], ['LOAD', 'out']] as const) {
      const pareja = puertos.filter(p => p.id.startsWith(`${prefijo}-`));
      if (pareja.length) grupos.push({ etiqueta: nombre, x: pareja.reduce((s, p) => s + p.ancla.x, 0) / pareja.length, y: alto - 46 });
    }
  }
  return {
    plantilla: ficha.vista, ancho, alto,
    colorCarcasa: ficha.frente.disposicion?.colorCarcasa ?? '#E9EDF2',
    silueta: ficha.frente.disposicion?.silueta,
    carcasa, pantalla,
    ...(mppt ? { modulo: { x: 34, y: 56, ancho: ancho - 68, alto: 155 }, franja: { y: 230, alto: 36 },
      bornera: { y: alto - 67, alto: 55, division: alto - 42 } } : {}),
    leds, botones, grupos, puertos,
  };
}
