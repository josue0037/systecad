// Esquema de un nodo para comparar dos versiones lado a lado: edificios,
// contenedores y equipos como cajas anidadas, y los cables como líneas entre
// equipos. No es el lienzo a escala: es un plano simple y estable, para que
// quien revisa vea de un vistazo qué se agregó, se quitó o cambió.
import { datosDeNodo, type NombresComparacion } from './comparar';

export interface CajaEsquema {
  pieza: 'edificio' | 'contenedor' | 'equipo';
  id: string;
  x: number; y: number; w: number; h: number;
  titulo: string;
  /** Segunda línea de un equipo: número de serie o estado. */
  detalle?: string;
}
export interface CableEsquema {
  id: string;
  x1: number; y1: number; x2: number; y2: number;
  /** Desvío de la curva (px) cuando hay varios cables entre los mismos equipos. */
  curva: number;
  titulo: string;
}
export interface EsquemaNodo { cajas: CajaEsquema[]; cables: CableEsquema[]; ancho: number; alto: number }

export const ESQUEMA = { equipoW: 172, equipoH: 54, hueco: 14, cabeza: 30, borde: 12, filaMax: 1240, filaEdificio: 820 };
const { equipoW, equipoH, hueco, cabeza, borde } = ESQUEMA;

type Registro = Record<string, unknown>;
const txt = (v: unknown): string => (v === undefined || v === null ? '' : typeof v === 'string' ? v.trim() : String(v));
const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
/** Orden estable: como están en el lienzo (arriba-abajo, izquierda-derecha) y luego por id. */
const porLugar = (a: [string, Registro], b: [string, Registro]) =>
  num(a[1].y) - num(b[1].y) || num(a[1].x) - num(b[1].x) || a[0].localeCompare(b[0]);

const ESTADO: Record<string, string> = { mantenimiento: 'Mantenimiento', falla: 'Falla', retirado: 'Retirado' };

interface Bloque { w: number; h: number; colocar: (x: number, y: number) => void }

/** Acomoda bloques en filas de ancho máximo `max`. */
function fluir(bloques: Bloque[], max: number): { w: number; h: number; colocar: (x: number, y: number) => void } {
  const pos: { b: Bloque; x: number; y: number }[] = [];
  let x = 0, y = 0, fila = 0, w = 0;
  for (const b of bloques) {
    if (x > 0 && x + b.w > max) { y += fila + hueco; x = 0; fila = 0; }
    pos.push({ b, x, y });
    x += b.w + hueco; fila = Math.max(fila, b.h); w = Math.max(w, x - hueco);
  }
  return { w, h: bloques.length ? y + fila : 0, colocar: (ox, oy) => pos.forEach(p => p.b.colocar(ox + p.x, oy + p.y)) };
}

/** `ancho`: ancho máximo de una fila (px); más angosto da un esquema más alto, mejor para ponerlo lado a lado. */
export function esquemaNodo(entrada: unknown, nombres: NombresComparacion = {}, { ancho = ESQUEMA.filaMax }: { ancho?: number } = {}): EsquemaNodo {
  const d = datosDeNodo(entrada);
  const cajas: CajaEsquema[] = [];
  const centro = new Map<string, { x: number; y: number }>();

  const equipo = (id: string, e: Registro): Bloque => ({
    w: equipoW, h: equipoH,
    colocar: (x, y) => {
      const serie = txt(e.serialNumber);
      const estado = ESTADO[txt(e.status)];
      cajas.push({
        pieza: 'equipo', id, x, y, w: equipoW, h: equipoH,
        titulo: nombres.modelo?.(txt(e.modelId)) || txt(e.modelId) || 'Equipo',
        detalle: [estado, serie ? `S/N ${serie}` : ''].filter(Boolean).join(' · ') || undefined,
      });
      centro.set(id, { x: x + equipoW / 2, y: y + equipoH / 2 });
    },
  });
  /** Equipos en rejilla (hasta 3 columnas) dentro de un marco con título. */
  const grupo = (pieza: 'contenedor' | 'edificio', id: string, titulo: string, hijos: Bloque[], max: number): Bloque => {
    const dentro = fluir(hijos, max);
    const w = Math.max(dentro.w, equipoW) + borde * 2;
    const h = cabeza + Math.max(dentro.h, 24) + borde;
    return {
      w, h,
      colocar: (x, y) => { cajas.push({ pieza, id, x, y, w, h, titulo }); dentro.colocar(x + borde, y + cabeza); },
    };
  };

  const devices = Object.entries(d.devices).sort(porLugar);
  const containers = Object.entries(d.containers).sort(porLugar);
  const buildings = Object.entries(d.buildings).sort(porLugar);
  const enContenedor = (cid: string) => devices.filter(([, e]) => txt(e.containerId) === cid);
  const contenedor = ([id, c]: [string, Registro]) => {
    const hijos = enContenedor(id);
    const cols = Math.min(3, Math.max(1, Math.ceil(Math.sqrt(hijos.length))));
    return grupo('contenedor', id, txt(c.name) || 'Contenedor', hijos.map(([i, e]) => equipo(i, e)), cols * (equipoW + hueco) - hueco);
  };
  const existeContenedor = (e: Registro) => !!e.containerId && !!d.containers[txt(e.containerId)];
  const existeEdificio = (v: Registro) => !!v.buildingId && !!d.buildings[txt(v.buildingId)];

  const arriba: Bloque[] = [];
  for (const [id, b] of buildings) {
    const hijos = [
      ...containers.filter(([, c]) => txt(c.buildingId) === id).map(contenedor),
      ...devices.filter(([, e]) => !existeContenedor(e) && txt(e.buildingId) === id).map(([i, e]) => equipo(i, e)),
    ];
    arriba.push(grupo('edificio', id, txt(b.name) || 'Edificio', hijos, Math.max(equipoW, Math.min(ESQUEMA.filaEdificio, ancho - borde * 2))));
  }
  arriba.push(...containers.filter(([, c]) => !existeEdificio(c)).map(contenedor));
  arriba.push(...devices.filter(([, e]) => !existeContenedor(e) && !existeEdificio(e)).map(([i, e]) => equipo(i, e)));

  const todo = fluir(arriba, ancho);
  todo.colocar(borde, borde);

  // Cables: varios entre el mismo par se abren en abanico.
  const pares = new Map<string, string[]>();
  const conexiones = Object.entries(d.connections).sort(([a], [b]) => a.localeCompare(b));
  for (const [id, c] of conexiones) {
    const par = [txt(c.sourceDeviceId), txt(c.targetDeviceId)].sort().join('|');
    pares.set(par, [...(pares.get(par) ?? []), id]);
  }
  const cables: CableEsquema[] = [];
  for (const [id, c] of conexiones) {
    const a = centro.get(txt(c.sourceDeviceId));
    const b = centro.get(txt(c.targetDeviceId));
    if (!a || !b) continue;
    const grupoPar = pares.get([txt(c.sourceDeviceId), txt(c.targetDeviceId)].sort().join('|')) ?? [id];
    const k = grupoPar.indexOf(id);
    const puertos = [txt(c.sourcePort), txt(c.targetPort)].filter(Boolean).join(' → ');
    cables.push({
      id, x1: a.x, y1: a.y, x2: b.x, y2: b.y,
      curva: (k - (grupoPar.length - 1) / 2) * 22,
      titulo: [nombres.tipoCable?.(txt(c.cableTypeId)) || txt(c.cableTypeId) || 'Cable', puertos].filter(Boolean).join(': '),
    });
  }
  return { cajas, cables, ancho: Math.max(todo.w + borde * 2, 240), alto: Math.max(todo.h + borde * 2, 120) };
}
