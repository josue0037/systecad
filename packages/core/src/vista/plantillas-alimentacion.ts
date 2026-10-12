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

const MAX_POR_FILA = 7;
const PASO_PUERTO = 64;
const ANCHO_CARACTER = 0.6;
const MARGEN_TITULO = 16;

/** Recorta el título para que quepa centrado dentro de la carcasa. */
export function tituloAlimentacion(texto: string, anchoCarcasa: number, tamano: number): string {
  const maximo = Math.max(4, Math.floor((anchoCarcasa - MARGEN_TITULO) / (tamano * ANCHO_CARACTER)));
  return texto.length > maximo ? `${texto.slice(0, maximo - 1)}…` : texto;
}

const ROTULO_PLUG = 'plug CD';
const SEPARACION_POLOS = 3;

/** Polo negativo de un jack: comparte lugar con su positivo, porque a la vista es un solo plug. */
function poloFusionado(ficha: FichaModelo, puerto: FichaModelo['puertos'][number]): string | undefined {
  if (puerto.conector.familia !== 'DC-JACK' || puerto.polaridad !== '-' || !puerto.id.endsWith('-n')) return undefined;
  const positivo = `${puerto.id.slice(0, -2)}-p`;
  return ficha.puertos.some(p => p.id === positivo && p.conector.familia === 'DC-JACK') ? positivo : undefined;
}

export function planoAlimentacion(ficha: FichaModelo): PlanoVista {
  const fusion = new Map(ficha.puertos.flatMap(p => {
    const positivo = poloFusionado(ficha, p);
    return positivo ? [[p.id, positivo] as const] : [];
  }));
  const visibles = ficha.puertos.filter(p => !fusion.has(p.id));
  const total = visibles.length;
  const filas = Math.max(1, Math.ceil(total / MAX_POR_FILA));
  // Filas parejas: 7 puertos caben en una; 12 se reparten 6 y 6.
  const porFila = Math.max(1, Math.ceil(total / filas));
  const columnas = Math.min(porFila, total);
  const ancho = Math.max(260, columnas * PASO_PUERTO + 50);
  const alto = Math.max(170, filas * 100 + 70);
  const carcasa = { x: 12, y: 12, ancho: ancho - 24, alto: alto - 24 };
  const centros = new Map(visibles.map((p, indice) => {
    const fila = Math.floor(indice / porFila), columna = indice % porFila;
    const elementos = Math.min(porFila, total - fila * porFila);
    return [p.id, { x: ancho / 2 + (columna - (elementos - 1) / 2) * PASO_PUERTO, y: filas > 1 ? 85 + fila * 100 : 83 }] as const;
  }));
  const fusionados = new Set(fusion.values());
  // Las dos puntas salen del mismo plug, apenas separadas para que cada conductor tenga su ancla.
  const desfaseAncla = (id: string) => fusion.has(id) ? SEPARACION_POLOS : fusionados.has(id) ? -SEPARACION_POLOS : 0;
  const puertos: PuertoDibujo[] = ficha.puertos.map(p => {
    const centro = centros.get(fusion.get(p.id) ?? p.id)!;
    const forma = FORMAS[p.conector.familia] ?? 'borne';
    const [w, h] = TAMANO[forma];
    return { id: p.id, cara: 'frente', forma, x: centro.x - w / 2, y: centro.y - h / 2,
      ancho: w, alto: h, ancla: { x: centro.x + desfaseAncla(p.id), y: centro.y }, etiqueta: p.nombre,
      ...(p.polaridad ? { polaridad: p.polaridad } : {}),
      ...(p.tipo === 'poe-out' ? { poe: 'out' as const } : {}) };
  });
  const rotulos: RotuloVista[] = puertos.filter(p => !fusion.has(p.id)).map(p => {
    const texto = fusionados.has(p.id) ? ROTULO_PLUG : p.id.length > 9 ? `${p.id.slice(0, 8)}…` : p.id;
    const tamano = 8, anchoTexto = texto.length * tamano * 0.58;
    return { id: `puerto:${p.id}`, texto, tamano, color: '#243140',
      x: p.x + p.ancho / 2 - anchoTexto / 2, y: p.y + p.alto + 6, ancho: anchoTexto, alto: 10 };
  });
  return { plantilla: ficha.vista, ancho, alto, colorCarcasa: COLOR, colorTextoCarcasa: '#243140',
    carcasa, carasFisicas: [], superficies: [{ id: 'carcasa-alimentacion', ...carcasa, color: COLOR }],
    leds: [], botones: [], grupos: [], puertos, rotulos };
}
