import type { FichaModelo } from '../ficha';
import { planoAlimentacion, VISTAS_ALIMENTACION } from './plantillas-alimentacion';
import { nombreDeConector, poloPrincipalDeJack } from '../reglas/cable-par';
export { tituloAlimentacion } from './plantillas-alimentacion';

type Puerto = FichaModelo['puertos'][number];
export type PlantillaVista = FichaModelo['vista'];
export type FormaPuerto = 'borne' | 'rj45' | 'sfp' | 'jack' | 'mc4' | 'rpsma' | 'ac' | 'optico' | 'usb';
export type Cara = 'frente' | 'abajo' | 'arriba' | 'izq' | 'der';
export interface Punto { x: number; y: number }
export interface Caja { x: number; y: number; ancho: number; alto: number }
export interface RotuloVista extends Caja { id: string; texto: string; tamano: number; color: string }
export interface SuperficieDecorativa extends Caja { id: string; color: string }
export interface PuertoDibujo {
  id: string;
  cara: Cara;
  forma: FormaPuerto;
  x: number; y: number; ancho: number; alto: number;
  ancla: Punto;
  etiqueta: string;
  polaridad?: '+' | '-';
  poe?: 'in' | 'out';
  genero?: 'macho' | 'hembra';
  contactosCa?: number;
  /** Fibra: el adaptador se pinta azul (UPC) o verde (APC), como en campo. */
  pulido?: 'UPC' | 'APC';
}
export interface PlanoVista {
  plantilla: PlantillaVista;
  ancho: number; alto: number;
  colorCarcasa: string;
  colorTextoCarcasa: string;
  colorTapa?: string;
  superficies: SuperficieDecorativa[];
  silueta?: NonNullable<NonNullable<FichaModelo['frente']['disposicion']>['silueta']>;
  carcasa: { x: number; y: number; ancho: number; alto: number };
  carasFisicas: { id: Cara; caja: Caja; leyenda: string; tamanoLeyenda: number }[];
  pantalla?: { x: number; y: number; ancho: number; alto: number };
  modulo?: { x: number; y: number; ancho: number; alto: number };
  franja?: { y: number; alto: number };
  bornera?: { y: number; alto: number; division?: number };
  leds: { id: string; nombre: string; x: number; y: number }[];
  botones: { etiqueta: string; x: number; y: number; cara?: Cara }[];
  grupos: { etiqueta: string; x: number; y: number }[];
  puertos: PuertoDibujo[];
  rotulos: RotuloVista[];
}

const FORMA: Record<Puerto['conector']['familia'], FormaPuerto> = {
  TERMINAL: 'borne', RJ45: 'rj45', SFP: 'sfp', 'DC-JACK': 'jack', MC4: 'mc4',
  'RP-SMA': 'rpsma', N: 'rpsma', AC: 'ac', SC: 'optico', LC: 'optico', USB: 'usb', FUSION: 'optico',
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
  'controlador-mppt': [270, 430], router: [300, 180], bateria: [265, 190],
  'panel-fv': [220, 330], 'radio-cpe': [270, 290], 'radio-base': [275, 310],
  inversor: [320, 190], cargador: [310, 180], 'inyector-poe': [270, 135],
  olt: [520, 210], odf: [520, 190], switch: [300, 160], antena: [200, 380],
  'modulo-sfp': [320, 140], splitter: [320, 150], cierre: [520, 190],
};

function tamano(ficha: FichaModelo): [number, number] | null {
  const base = TAMANOS[ficha.vista];
  if (!base) return null;
  const silueta = ficha.frente.disposicion?.silueta;
  if (ficha.vista === 'router') {
    const frontales = ficha.frente.disposicion?.caras.find(c => c.id === 'frente')?.puertos.length ?? ficha.puertos.length;
    return [silueta === 'rack' ? 520 : Math.max(300, Math.min(520, frontales * 38 + 36)),
      silueta === 'antenas' ? 275 : silueta === 'rack' ? 250 : silueta === 'caja' ? 220 : 180];
  }
  if (ficha.vista === 'radio-cpe' && silueta === 'plato') return [300, 290];
  if (ficha.vista === 'splitter') return [Math.min(520, Math.max(320, ficha.puertos.length * 40 + 70)), base[1]];
  if (ficha.vista === 'switch') {
    const frontales = ficha.frente.disposicion?.caras.find(c => c.id === 'frente')?.puertos.length ?? ficha.puertos.length;
    if (frontales > 12) return [520, 230];
    return [Math.max(300, frontales * 38 + 70), base[1]];
  }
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
    return { x: 42 + i * (ancho - 84) / (n - 1), y: 50 };
  }
  const paso = Math.min(vista === 'controlador-mppt' ? 30 : 38, (ancho - 34) / Math.max(n, 1));
  const x = ancho / 2 + (i - (n - 1) / 2) * paso;
  return { x, y: cara === 'arriba' ? 26 : cara === 'abajo' ? alto - 30 : vista === 'router' ? 103 : alto - 75 };
}

function crearPuerto(p: Puerto, cara: Cara, centro: Punto, desplazamiento = 0, contactosCa?: number): PuertoDibujo {
  const forma = FORMA[p.conector.familia];
  const { ancho, alto } = TAMANO[forma];
  const altoDibujo = forma === 'ac' && contactosCa === 2 ? 46 : alto;
  const x = centro.x - ancho / 2, y = centro.y - altoDibujo / 2;
  return {
    id: p.id, cara, forma, x, y, ancho, alto: altoDibujo,
    ancla: { x: centro.x + desplazamiento, y: centro.y + desplazamiento },
    etiqueta: rotuloCorto(p.nombre, 8),
    ...(p.polaridad ? { polaridad: p.polaridad } : {}),
    ...(p.conector.genero ? { genero: p.conector.genero } : {}),
    ...(forma === 'ac' && contactosCa === 2 ? { contactosCa } : {}),
    ...(p.tipo === 'poe-in' ? { poe: 'in' as const } : p.tipo === 'poe-out' ? { poe: 'out' as const } : {}),
    ...(p.pulido ? { pulido: p.pulido } : {}),
  };
}

function rotulo(id: string, texto: string, x: number, y: number, tamano = 7, color = '#243140'): RotuloVista {
  const ancho = Math.max(4, texto.length * tamano * 0.58);
  return { id, texto, x: x - ancho / 2, y, ancho, alto: tamano + 2, tamano, color };
}

function nombreBoton(nombre: string): string {
  if (nombre.length <= 9) return nombre;
  if (nombre.startsWith('Interruptor ON/OFF')) return 'ON/OFF';
  if (nombre.startsWith('Interruptor de modo')) return 'MODO';
  if (nombre.startsWith('Interruptor')) return 'I/O';
  if (nombre.startsWith('DIP 3 Stage')) return '3/2 STG';
  if (nombre.startsWith('Io Adj.')) return 'I ADJ';
  if (nombre.startsWith('Vo Adj.')) return 'V ADJ';
  const sw = nombre.match(/DIP SW(\d+)(?:[–-]SW(\d+))?/);
  if (sw) return sw[2] ? `SW${sw[1]}-${sw[2]}` : `SW${sw[1]}`;
  if (nombre.startsWith('WPS/Reset')) return 'WPS';
  return rotuloCorto(nombre, 9);
}

/** La geometría sale de la familia y del orden físico declarado en la ficha. */
export function planoVista(ficha: FichaModelo): PlanoVista | null {
  if (VISTAS_ALIMENTACION.has(ficha.vista)) return planoAlimentacion(ficha);
  const dimensiones = tamano(ficha);
  if (!dimensiones) return null;
  const [anchoFrente, alto] = dimensiones;
  const carasDeclaradas = new Set(caraDe(ficha).map(c => c.id));
  const lateralSeparado = (ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'caja') ||
    ficha.vista === 'inversor' || ficha.vista === 'cargador';
  const extraIzq = lateralSeparado && carasDeclaradas.has('izq') ? 50 : 0;
  const extraDer = lateralSeparado && carasDeclaradas.has('der') ? 50 : 0;
  const ancho = anchoFrente + extraIzq + extraDer;
  const carcasa = { x: 16 + extraIzq, y: 16, ancho: anchoFrente - 32, alto: alto - 32 };
  const cajaLateral = (id: 'izq' | 'der'): Caja => ({
    x: id === 'izq' ? carcasa.x - 48 : carcasa.x + carcasa.ancho + 8,
    y: ficha.vista === 'router' ? carcasa.y + 16 : ficha.vista === 'inversor' ? carcasa.y + 14 : carcasa.y + 12,
    ancho: 40,
    alto: ficha.vista === 'router' ? carcasa.alto - 30 : ficha.vista === 'inversor' ? carcasa.alto - 28 : carcasa.alto - 24,
  });
  const puertosPorId = new Map(ficha.puertos.map(p => [p.id, p]));
  const puertos: PuertoDibujo[] = [];
  for (const cara of caraDe(ficha)) {
    cara.puertos.forEach((grupo, i) => {
      let centro = posicion(cara.id, i, cara.puertos.length, anchoFrente, alto, ficha.vista);
      if (lateralSeparado && (cara.id === 'izq' || cara.id === 'der')) {
        const caja = cajaLateral(cara.id);
        const inicio = caja.y + (ficha.vista === 'router' ? 78 : 35);
        const paso = cara.puertos.length > 1 ? Math.min(35, (caja.alto - 54) / (cara.puertos.length - 1)) : 0;
        centro = { x: caja.x + caja.ancho / 2, y: inicio + i * paso };
      } else if (extraIzq) centro = { ...centro, x: centro.x + extraIzq };
      if (ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'rack' && cara.id === 'frente')
        centro = { x: [45, 90, 128, 166, 204, 242, 330, 368, 406, 444, 482][i] ?? centro.x, y: 103 };
      // OLT: una fila al frente arriba de la cara trasera; ODF: dos filas de 12 adaptadores
      if (ficha.vista === 'olt' && cara.id === 'frente') centro = { ...centro, y: 90 };
      if (ficha.vista === 'odf' && cara.id === 'frente')
        centro = { x: anchoFrente / 2 + ((i % 12) - 5.5) * 36, y: i < 12 ? 72 : 124 };
      // Switch de 16 o más puertos: dos filas, como el frente de un equipo de rack
      if (ficha.vista === 'switch' && cara.id === 'frente' && cara.puertos.length > 12) {
        const porFila = Math.ceil(cara.puertos.length / 2);
        centro = { x: anchoFrente / 2 + ((i % porFila) - (porFila - 1) / 2) * 36, y: i < porFila ? 72 : 124 };
      }
      if (ficha.vista === 'controlador-mppt' && cara.id === 'abajo') {
        const esEnergia = (entrada: string) => entrada.split('|').some(id => /^(pv|bat|out)-[pn]$/.test(id));
        const fila = cara.puertos.filter(entrada => esEnergia(entrada) === esEnergia(grupo));
        const indice = fila.indexOf(grupo);
        const paso = Math.min(esEnergia(grupo) ? 30 : 38, (ancho - 55) / Math.max(fila.length, 1));
        centro = { x: ancho / 2 + (indice - (fila.length - 1) / 2) * paso, y: esEnergia(grupo) ? 338 : 392 };
      }
      const ids = grupo.split('|');
      ids.forEach((id, j) => {
        const puerto = puertosPorId.get(id);
        if (puerto) puertos.push(crearPuerto(puerto, cara.id, centro,
          ids.length > 1 ? (j === 0 ? -4 : 4) : 0, ficha.frente.disposicion?.contactosCa));
      });
    });
  }
  const ledPos = ficha.frente.disposicion?.leds?.posicion ?? 'fila';
  const leds = ficha.frente.leds.map((led, i) => ({
    id: led.id, nombre: rotuloCorto(led.nombre, 8),
    x: ledPos === 'columna-izq' ? (ficha.vista === 'radio-base' ? 89 : 53)
      : ledPos === 'arriba' ? (ficha.vista === 'router' ? ficha.frente.disposicion?.silueta === 'rack' ? 284 : 35 + i * 26
        : carcasa.x + carcasa.ancho / 2 + (i - (ficha.frente.leds.length - 1) / 2) * 26)
        : carcasa.x + carcasa.ancho / 2 + (i - (ficha.frente.leds.length - 1) / 2) * 32,
    y: ledPos === 'columna-izq' ? 95 + i * 23 : ledPos === 'arriba' ? ficha.vista.startsWith('radio-') ? 89
      : ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'antenas' ? 200
        : ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'rack' ? 103 : 55
      : ficha.vista === 'controlador-mppt' ? 74 : 83,
  }));
  // En un router de caja el botón va en el lateral derecho solo si la ficha declara ese lateral.
  const botonLateral = ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'caja' && carasDeclaradas.has('der');
  const botones = ficha.frente.botones.map((etiqueta, i) => ({
    etiqueta: nombreBoton(etiqueta),
    x: botonLateral ? cajaLateral('der').x + 20
      : ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'rack' ? 35 + i * 20
        : carcasa.x + carcasa.ancho / 2 + (i - (ficha.frente.botones.length - 1) / 2) * Math.min(42, (anchoFrente - 35) / ficha.frente.botones.length),
    y: ficha.vista === 'controlador-mppt' ? 184
      : botonLateral ? (etiqueta.toLowerCase().includes('mode') ? 72 : 150)
        : ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'rack' ? 165
          : ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'antenas' ? 170
            : ficha.vista.startsWith('radio-') ? alto - 72
              : ficha.vista === 'cargador' ? alto - 60 : ficha.vista === 'inversor' ? alto - 55 : alto - 40,
    ...(botonLateral ? { cara: 'der' as Cara } : {}),
  }));
  const mppt = ficha.vista === 'controlador-mppt';
  const pantalla = ficha.frente.pantalla ? {
    x: mppt ? 92 : 60, y: mppt ? 80 : 70, ancho: mppt ? 136 : ancho - 120, alto: mppt ? 65 : 44,
  } : undefined;
  const carasFisicas: PlanoVista['carasFisicas'] = [];
  const caras = carasDeclaradas;
  if (ficha.vista === 'router' && ficha.frente.disposicion?.silueta === 'caja' && caras.has('der'))
    carasFisicas.push({ id: 'der', caja: cajaLateral('der'), leyenda: 'LATERAL', tamanoLeyenda: 8 });
  if ((ficha.vista === 'router' || ficha.vista === 'olt' || ficha.vista === 'switch') && caras.has('abajo'))
    carasFisicas.push({ id: 'abajo', caja: { x: 16, y: alto - 70, ancho: ancho - 32, alto: 66 }, leyenda: 'TRASERA', tamanoLeyenda: 8 });
  if (ficha.vista.startsWith('radio-') && caras.has('abajo'))
    carasFisicas.push({ id: 'abajo', caja: { x: 22, y: alto - 49, ancho: ancho - 44, alto: 45 }, leyenda: 'INFERIOR', tamanoLeyenda: 8 });
  if (ficha.vista === 'panel-fv' && caras.has('abajo'))
    carasFisicas.push({ id: 'abajo', caja: { x: 28, y: alto - 69, ancho: ancho - 56, alto: 58 }, leyenda: 'POSTERIOR', tamanoLeyenda: 8 });
  if (ficha.vista === 'inversor' || ficha.vista === 'cargador') {
    if (caras.has('izq')) carasFisicas.push({ id: 'izq', caja: cajaLateral('izq'), leyenda: 'LATERAL', tamanoLeyenda: 8 });
    if (caras.has('der')) carasFisicas.push({ id: 'der', caja: cajaLateral('der'), leyenda: 'LATERAL', tamanoLeyenda: 8 });
  }
  if (ficha.vista === 'inyector-poe') {
    carasFisicas.push({ id: 'izq', caja: { x: 5, y: 38, ancho: 70, alto: 60 }, leyenda: 'DATOS', tamanoLeyenda: 8 });
    carasFisicas.push({ id: 'der', caja: { x: 211, y: 47, ancho: 56, alto: 41 }, leyenda: 'PoE', tamanoLeyenda: 8 });
  }
  const grupos: PlanoVista['grupos'] = [];
  if (mppt) {
    for (const [nombre, prefijo] of [['PV', 'pv'], ['BAT', 'bat'], ['LOAD', 'out']] as const) {
      const pareja = puertos.filter(p => p.id.startsWith(`${prefijo}-`));
      if (pareja.length) grupos.push({ etiqueta: nombre, x: pareja.reduce((s, p) => s + p.ancla.x, 0) / pareja.length, y: 310 });
    }
  }
  const rotulos: RotuloVista[] = [];
  for (const p of puertos.filter((actual, i, todos) => todos.findIndex(otro => otro.x === actual.x && otro.y === actual.y) === i)) {
    const centroX = p.x + p.ancho / 2;
    const energiaMppt = mppt && p.y < 360 && p.cara === 'abajo';
    const original = ficha.puertos.find(item => item.id === p.id);
    // El jack es un solo punto: se rotula una vez, sin polos.
    if (original && poloPrincipalDeJack(ficha, original).id !== p.id) continue;
    const texto = p.cara === 'arriba' && p.polaridad ? p.polaridad : original ? nombreDeConector(ficha, original) : p.id;
    // Un rótulo al lado del puerto se aleja lo necesario para no taparlo, por largo que sea.
    const alLado = p.ancho / 2 + (texto.length * 8 * 0.58) / 2 + 4;
    // El marco naranja ya comunica PoE out y el tipo del puerto viene del dato.
    const y = p.cara === 'arriba' && !p.polaridad ? p.y - 14
      : lateralSeparado && (p.cara === 'izq' || p.cara === 'der') ? p.y + p.alto + 2
        : p.cara === 'izq' || p.cara === 'der' ? p.y + (p.alto - 9) / 2
        : p.y + p.alto + 4;
    const x = lateralSeparado && (p.cara === 'izq' || p.cara === 'der') ? centroX
      : p.cara === 'izq' ? centroX + Math.max(32, alLado) : p.cara === 'der' ? centroX - Math.max(33, alLado) : centroX;
    const oscuro = mppt || ficha.vista === 'inversor' || ficha.vista === 'cargador' ||
      (ficha.vista === 'router' && ficha.frente.disposicion?.silueta !== 'antenas' && p.cara !== 'frente');
    if (energiaMppt && p.polaridad) rotulos.push(rotulo(`signo:${p.id}`, p.polaridad, x, y, 8,
      p.polaridad === '+' ? '#F19A8B' : '#F8FAFC'));
    rotulos.push(rotulo(`puerto:${p.id}`, texto, x, energiaMppt ? y + 12 : y, 8,
      p.polaridad === '+' ? '#D84B43' : oscuro ? '#F8FAFC' : '#243140'));
  }
  for (const [i, b] of botones.entries()) rotulos.push(rotulo(`boton:${i}`, b.etiqueta, b.x, b.y + 11, 8,
    mppt || ficha.vista === 'inversor' || ficha.vista === 'cargador' ||
    (ficha.vista === 'router' && ficha.frente.disposicion?.silueta !== 'antenas') ? '#F8FAFC' : '#243140'));
  for (const g of grupos) rotulos.push(rotulo(`grupo:${g.etiqueta}`, g.etiqueta, g.x, g.y, 9, '#F8FAFC'));
  if (mppt && ledPos === 'columna-izq') for (const l of leds) {
    const nombre = rotulo(`led:${l.id}`, l.nombre, l.x + 23, l.y - 5, 8, '#F8FAFC');
    rotulos.push(nombre);
  }
  const superficies: SuperficieDecorativa[] = [
    ...(mppt ? [{ id: 'carcasa-mppt', x: carcasa.x, y: carcasa.y, ancho: carcasa.ancho, alto: carcasa.alto,
      color: ficha.frente.disposicion?.colorCarcasa ?? '#E9EDF2' }] : []),
    ...(ficha.vista === 'router' ? [{ id: 'carcasa-router', x: carcasa.x, y: ficha.frente.disposicion?.silueta === 'antenas' ? 65 : carcasa.y + 16,
      ancho: carcasa.ancho, alto: ficha.frente.disposicion?.silueta === 'antenas' ? 150 : carcasa.alto - 30, color: ficha.frente.disposicion?.colorCarcasa ?? '#E9EDF2' }] : []),
    ...(['olt', 'odf', 'switch', 'modulo-sfp', 'splitter', 'cierre'].includes(ficha.vista) ? [{ id: `carcasa-${ficha.vista}`,
      x: carcasa.x, y: carcasa.y, ancho: carcasa.ancho, alto: carcasa.alto, color: ficha.frente.disposicion?.colorCarcasa ?? '#2F3338' }] : []),
    ...(ficha.vista === 'inversor' ? [{ id: 'carcasa-inversor', x: carcasa.x, y: carcasa.y + 14, ancho: carcasa.ancho, alto: carcasa.alto - 28,
      color: ficha.frente.disposicion?.colorCarcasa ?? '#E9EDF2' }] : []),
    ...(ficha.vista === 'cargador' ? [{ id: 'carcasa-cargador', x: carcasa.x, y: carcasa.y + 12, ancho: carcasa.ancho, alto: carcasa.alto - 24,
      color: ficha.frente.disposicion?.colorCarcasa ?? '#E9EDF2' }] : []),
    ...carasFisicas.filter(c => lateralSeparado && (c.id === 'izq' || c.id === 'der')).map(c => ({
      id: `lateral:${c.id}`, ...c.caja, color: ficha.frente.disposicion?.colorCarcasa ?? '#E9EDF2',
    })),
    ...(mppt ? [
      { id: 'modulo-mppt', x: 34, y: 56, ancho: ancho - 68, alto: 155, color: ficha.frente.leds.length > 2 ? '#4B5F9E' : '#DBDEE4' },
      { id: 'franja-mppt', x: 38, y: 228, ancho: ancho - 76, alto: 39, color: ficha.frente.leds.length > 2 ? '#4D65A6' : '#4D4E53' },
      { id: 'panel-bornera', x: 30, y: 300, ancho: ancho - 60, alto: 124, color: '#3E434B' },
    ] : []),
    ...(ficha.vista === 'router' && ficha.frente.disposicion?.silueta !== 'antenas' ? [
      { id: 'marco-puertos-router', x: carcasa.x + 8, y: 88, ancho: carcasa.ancho - 16, alto: 46, color: '#A6ABB1' },
    ] : []),
    ...(ficha.vista === 'inversor' ? [
      { id: 'panel-inversor', x: carcasa.x + 26, y: 73, ancho: carcasa.ancho - 52, alto: 58,
        color: ficha.marca === 'EPEVER' ? '#3E95CC' : '#C3DEE3' },
    ] : []),
    ...(ficha.vista === 'cargador' ? [
      { id: 'panel-cargador', x: carcasa.x + 46, y: 68, ancho: carcasa.ancho - 92, alto: 55, color: '#454B50' },
    ] : []),
    ...puertos.filter(p => p.poe === 'out').map(p => ({
      id: `marco-poe:${p.id}`, x: p.x - 3, y: p.y - 3, ancho: p.ancho + 6, alto: p.alto + 6, color: '#E8892B',
    })),
  ];
  const luminancia = (hex: string) => hex.slice(1).match(/.{2}/g)!
    .map(c => parseInt(c, 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const r of rotulos) {
    const x = r.x + r.ancho / 2, y = r.y + r.alto / 2;
    const fondo = [...superficies].reverse().find(s =>
      x >= s.x && x <= s.x + s.ancho && y >= s.y && y <= s.y + s.alto);
    if (!fondo) continue;
    const claro = luminancia('#FFFFFF'), oscuro = luminancia('#111827'), fondoLum = luminancia(fondo.color);
    const ratio = (a: number, b: number) => (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
    r.color = ratio(claro, fondoLum) >= ratio(oscuro, fondoLum) ? '#FFFFFF' : '#111827';
  }
  return {
    plantilla: ficha.vista, ancho, alto,
    colorCarcasa: ficha.frente.disposicion?.colorCarcasa ?? '#E9EDF2',
    colorTextoCarcasa: luminancia(ficha.frente.disposicion?.colorCarcasa ?? '#E9EDF2') > 0.3 ? '#243140' : '#F8FAFC',
    silueta: ficha.frente.disposicion?.silueta,
    colorTapa: ficha.frente.disposicion?.colorTapa,
    carcasa, carasFisicas, pantalla,
    superficies,
    ...(mppt ? { modulo: { x: 34, y: 56, ancho: ancho - 68, alto: 155 }, franja: { y: 230, alto: 36 },
      bornera: { y: 294, alto: 136, division: 375 } } : {}),
    leds, botones, grupos, puertos, rotulos,
  };
}
