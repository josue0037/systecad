import { evaluarEstados, type FichaModelo } from '../ficha';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama } from '../reglas/magnitudes';

type Puerto = FichaModelo['puertos'][number];
export type ZonaPuertos = 'energia' | 'red' | 'rf';
export type MedioCable = 'cd' | 'ca' | 'utp' | 'fibra' | 'rf';

export const COLORES_CABLE = {
  cdPositivo: '#DC2626', cdNegativo: '#111827', ca: '#92400E',
  utp: '#2563EB', fibra: '#EAB308', rf: '#7C3AED',
} as const;

export function agruparPuertos(ficha: FichaModelo): Record<ZonaPuertos, Puerto[]> {
  const grupos: Record<ZonaPuertos, Puerto[]> = { energia: [], red: [], rf: [] };
  for (const puerto of ficha.puertos) {
    const zona: ZonaPuertos = puerto.tipo === 'rf' ? 'rf'
      : ['FV', 'bateria', 'carga-cd', 'ac'].includes(puerto.tipo) ? 'energia' : 'red';
    grupos[zona].push(puerto);
  }
  return grupos;
}

function medioPuerto(puerto: Puerto): MedioCable {
  if (puerto.tipo === 'ac') return 'ca';
  if (puerto.tipo === 'fibra' || puerto.tipo === 'sfp') return 'fibra';
  if (puerto.tipo === 'rf') return 'rf';
  if (['FV', 'bateria', 'carga-cd'].includes(puerto.tipo)) return 'cd';
  return 'utp';
}

export function medioCable(a: Puerto, b: Puerto): MedioCable {
  const am = medioPuerto(a), bm = medioPuerto(b);
  if (am === bm) return am;
  if (a.tipo === 'datos') return bm;
  if (b.tipo === 'datos') return am;
  return am;
}

export function colorMedio(medio: MedioCable, polaridad?: '+' | '-'): string {
  if (medio === 'cd') return polaridad === '-' ? COLORES_CABLE.cdNegativo : COLORES_CABLE.cdPositivo;
  return COLORES_CABLE[medio];
}

const COLORES_LED: Record<string, string> = {
  verde: '#16A34A', rojo: '#DC2626', amarillo: '#EAB308',
  ambar: '#D97706', naranja: '#EA580C', encendido: '#16A34A', apagado: '#64748B',
};

export function estadoLed(nombre: string): { color: string; parpadeo: 'no' | 'lento' | 'rapido' } {
  const base = nombre.split('-')[0];
  const color = COLORES_LED[base];
  if (!color) throw new Error(`Color de LED desconocido: ${nombre}`);
  const parpadeo = nombre.includes('parpadeo-rapido') ? 'rapido'
    : nombre.includes('parpadeo') ? 'lento' : 'no';
  return { color, parpadeo };
}

export function estadoEquipos(catalogo: FichaModelo[], dispositivos: DispositivoDiagrama[], conexiones: ConexionDiagrama[]) {
  const modelos = new Map(catalogo.map(ficha => [ficha.id, ficha]));
  const equipos = new Map(dispositivos.map(d => [d.id, d]));
  const magnitudes = calcularMagnitudes(catalogo, dispositivos, conexiones);
  const conectados = new Map(dispositivos.map(d => [d.id, new Set<string>()]));
  for (const c of conexiones) {
    conectados.get(c.desde)?.add(c.puertoDesde);
    conectados.get(c.hacia)?.add(c.puertoHacia);
    for (const [origenId, origenPuerto, destinoId, destinoPuerto] of [
      [c.desde, c.puertoDesde, c.hacia, c.puertoHacia],
      [c.hacia, c.puertoHacia, c.desde, c.puertoDesde],
    ]) {
      const origen = modelos.get(equipos.get(origenId)?.modeloId ?? '');
      const destino = modelos.get(equipos.get(destinoId)?.modeloId ?? '');
      const valor = magnitudes.get(origenId);
      if (!origen || !destino || !valor) continue;
      if (destino.rol === 'bateria' && ['bat-p', 'bat-n'].includes(origenPuerto) && ['t-p', 't-n'].includes(destinoPuerto)) {
        valor.voltajeBateria = magnitudes.get(destinoId)?.voltajeBateria;
      }
      if (destino.rol === 'panel-fv' && origenPuerto.startsWith('pv-')) {
        valor.vocEntrada = destino.puertos.find(p => p.id === destinoPuerto)?.voc;
      }
    }
  }
  const resultados = new Map<string, ReturnType<typeof evaluarEstados>>();
  for (const d of dispositivos) {
    const ficha = modelos.get(d.modeloId);
    if (ficha) resultados.set(d.id, evaluarEstados(ficha, {
      conectados: conectados.get(d.id) ?? new Set(),
      magnitudes: magnitudes.get(d.id) ?? {},
    }));
  }
  return resultados;
}
