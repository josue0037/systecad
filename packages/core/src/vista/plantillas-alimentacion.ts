import type { FichaModelo } from '../ficha';
import type { FormaPuerto, PlanoVista, PuertoDibujo, RotuloVista } from './plantillas';

const FORMAS: Record<string, FormaPuerto> = {
  AC: 'ac', TERMINAL: 'borne', 'DC-JACK': 'jack', RJ45: 'rj45',
};
const COLOR = '#E9EDF2';
const TAMANO: Record<FormaPuerto, [number, number]> = {
  ac: [28, 23], borne: [19, 19], jack: [20, 20], rj45: [27, 23],
  sfp: [29, 22], mc4: [16, 23], rpsma: [17, 17], optico: [18, 22], usb: [20, 12],
};

export const VISTAS_ALIMENTACION = new Set<FichaModelo['vista']>([
  'linea-ca', 'linea-cd', 'toma', 'eliminador', 'inyector-fuente', 'convertidor-cd',
]);

export function planoAlimentacion(ficha: FichaModelo): PlanoVista {
  const columnas = Math.min(6, ficha.puertos.length);
  const filas = Math.ceil(ficha.puertos.length / 6);
  const ancho = Math.max(260, columnas * 64 + 50);
  const alto = Math.max(170, filas * 100 + 70);
  const carcasa = { x: 12, y: 12, ancho: ancho - 24, alto: alto - 24 };
  const puertos: PuertoDibujo[] = ficha.puertos.map((p, indice) => {
    const fila = Math.floor(indice / 6), columna = indice % 6;
    const elementos = Math.min(6, ficha.puertos.length - fila * 6);
    const centroX = ancho / 2 + (columna - (elementos - 1) / 2) * 64;
    const centroY = filas > 1 ? 85 + fila * 100 : 83;
    const forma = FORMAS[p.conector.familia] ?? 'borne';
    const [w, h] = TAMANO[forma];
    return { id: p.id, cara: 'frente', forma, x: centroX - w / 2, y: centroY - h / 2,
      ancho: w, alto: h, ancla: { x: centroX, y: centroY }, etiqueta: p.nombre,
      ...(p.polaridad ? { polaridad: p.polaridad } : {}),
      ...(p.tipo === 'poe-out' ? { poe: 'out' as const } : {}) };
  });
  const rotulos: RotuloVista[] = puertos.map(p => {
    const texto = p.id.length > 9 ? `${p.id.slice(0, 8)}…` : p.id;
    const tamano = 8, anchoTexto = texto.length * tamano * 0.58;
    return { id: `puerto:${p.id}`, texto, tamano, color: '#243140',
      x: p.ancla.x - anchoTexto / 2, y: p.y + p.alto + 6, ancho: anchoTexto, alto: 10 };
  });
  return { plantilla: ficha.vista, ancho, alto, colorCarcasa: COLOR, colorTextoCarcasa: '#243140',
    carcasa, carasFisicas: [], superficies: [{ id: 'carcasa-alimentacion', ...carcasa, color: COLOR }],
    leds: [], botones: [], grupos: [], puertos, rotulos };
}
