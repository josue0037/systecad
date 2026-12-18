import { evaluarEstados, type FichaModelo } from '../ficha';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama } from '../reglas/magnitudes';
import { validarDiagrama } from '../reglas/motor';
import { VISTAS_ALIMENTACION } from './plantillas-alimentacion';
import { resolverEnergia } from '../reglas/energia';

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
  for (const zona of Object.keys(grupos) as ZonaPuertos[]) {
    const usados = new Set<string>();
    grupos[zona] = grupos[zona].flatMap(puerto => {
      if (usados.has(puerto.id)) return [];
      usados.add(puerto.id);
      const otroId = puerto.id.endsWith('-p') ? `${puerto.id.slice(0, -2)}-n`
        : puerto.id.endsWith('-n') ? `${puerto.id.slice(0, -2)}-p` : '';
      const otro = grupos[zona].find(item => item.id === otroId);
      if (otro && !usados.has(otro.id)) { usados.add(otro.id); return [puerto, otro]; }
      return [puerto];
    });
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

/** Qué lleva un cable, en palabras para quien aprende: separa datos de alimentación (QA-03, QA-06). */
export function describirCable(a: Puerto, b: Puerto): string {
  const medio = medioCable(a, b);
  if (medio === 'cd') {
    if (a.conector.familia === 'DC-JACK' && b.conector.familia === 'DC-JACK') return 'CD: un cable con plug (lleva + y −)';
    const polaridad = a.polaridad ?? b.polaridad;
    return polaridad === '+' ? 'CD positivo (+)' : polaridad === '-' ? 'CD negativo (−)' : 'Corriente directa';
  }
  if (medio === 'ca') return 'Corriente alterna';
  if (medio === 'fibra') return 'Fibra óptica: solo datos';
  if (medio === 'rf') return 'RF: coaxial a antena';
  const tipos = [a.tipo, b.tipo];
  if (tipos.includes('poe-out')) return 'UTP: datos + alimentación PoE';
  if (tipos.includes('poe-in')) return 'UTP: solo datos, sin PoE';
  return 'UTP: solo datos';
}

const SIN_FUENTE_DE_CARGA = 'Sin fuente de carga: la batería se descarga y deja de alimentar al sistema. ' +
  'Conecta panel → controlador → batería, o un cargador con corriente alterna.';

const COLORES_LED: Record<string, string> = {
  verde: '#16A34A', rojo: '#DC2626', amarillo: '#EAB308',
  ambar: '#D97706', naranja: '#EA580C', azul: '#2563EB', blanco: '#FFFFFF', encendido: '#F8FAFC', apagado: '#64748B',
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
  const energia = resolverEnergia(catalogo, dispositivos, conexiones);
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
        valor.vocEntrada ??= destino.puertos.find(p => p.id === destinoPuerto)?.voc;
      }
    }
  }
  const resultados = new Map<string, ReturnType<typeof evaluarEstados> & { enlaces?: string[] }>();
  for (const d of dispositivos) {
    const ficha = modelos.get(d.modeloId);
    if (ficha) {
      const estado = evaluarEstados(ficha, {
      conectados: conectados.get(d.id) ?? new Set(),
      magnitudes: magnitudes.get(d.id) ?? {},
      });
      // Toda vista de alimentación rotula su salida, también un inversor dibujado como toma.
      if (VISTAS_ALIMENTACION.has(ficha.vista)) {
        const salida = ficha.puertos.find(p => p.sentido === 'salida' && ['ac', 'carga-cd', 'poe-out'].includes(p.tipo));
        const senal = salida && energia.senalSalida(d.id, salida.id);
        if (senal) estado.pantalla = `${senal.voltaje} V ${senal.tipo} · ${senal.origen}`;
      }
      if (ficha.rol === 'bateria' && (conectados.get(d.id)?.size ?? 0) > 0 && !energia.cargaBateria(d.id)) {
        estado.alarmas.push({ nivel: 'AVISO', mensaje: SIN_FUENTE_DE_CARGA });
      }
      for (const prefijo of ['dc', 'bat']) {
        if (!ficha.puertos.some(p => p.id === `${prefijo}-p`) || !ficha.puertos.some(p => p.id === `${prefijo}-n`)) continue;
        const polos = conectados.get(d.id) ?? new Set<string>();
        if (polos.has(`${prefijo}-p`) !== polos.has(`${prefijo}-n`)) {
          estado.alarmas.push({ nivel: 'AVISO', mensaje: 'Circuito incompleto: conecta los polos positivo y negativo de la alimentación.' });
        }
      }
      resultados.set(d.id, estado);
    }
  }
  // Switch y router encendidos prenden el LED de enlace de cada puerto de datos con cable, como el real.
  for (const d of dispositivos) {
    const ficha = modelos.get(d.modeloId), estado = resultados.get(d.id);
    if (!ficha || !estado || !['switch', 'router'].includes(ficha.rol)) continue;
    const leds = Object.values(estado.leds);
    const m = magnitudes.get(d.id) ?? {};
    // sin LED de encendido en su ficha, basta con que le llegue energía
    const energizado = leds.length ? leds.some(v => v !== 'apagado')
      : [m.voltajeEntrada, m.poeEntradaV, m.voltajeCA].some(v => v !== undefined && Number.isFinite(v) && v > 0);
    const encendido = energizado && !estado.alarmas.some(a => a.nivel === 'BLOQUEO');
    if (!encendido) continue;
    const polos = conectados.get(d.id) ?? new Set<string>();
    estado.enlaces = ficha.puertos.filter(p => ['datos', 'poe-in', 'poe-out', 'sfp', 'fibra'].includes(p.tipo) && polos.has(p.id)).map(p => p.id);
  }
  const validaciones = validarDiagrama(catalogo, dispositivos, conexiones, {});
  for (const conexion of conexiones) {
    const avisos = validaciones.get(conexion.id)?.hallazgos.filter(h =>
      ['POE_INSUFICIENTE', 'POE_VOLTAJE', 'POLARIDAD', 'POLARIDAD_INDEFINIDA',
        'PERFIL_BATERIA', 'QUIMICA_CARGA', 'VOLTAJE', 'CORRIENTE_FUENTE',
        'CA_CD_DIRECTO', 'SALIDA_CON_SALIDA', 'MARGEN_VOLTAJE', 'PRESUPUESTO_CORRIENTE',
        'SUBVOLTAJE', 'FUENTES_DIRECTAS', 'INVERSOR_RED', 'JACK_SOLO_PLUG'].includes(h.codigo)) ?? [];
    if (!avisos.length) continue;
    const origen = modelos.get(equipos.get(conexion.desde)?.modeloId ?? '');
    const destinoId = origen?.puertos.find(p => p.id === conexion.puertoDesde)?.tipo === 'poe-in'
      ? conexion.desde : conexion.hacia;
    for (const h of avisos) {
      const afectados = h.codigo.startsWith('POE_') || h.codigo === 'MARGEN_VOLTAJE'
        ? [destinoId] : [conexion.desde, conexion.hacia];
      for (const id of afectados) {
        const estado = resultados.get(id);
        if (estado && !estado.alarmas.some(a => a.mensaje === h.mensaje))
          estado.alarmas.push({ nivel: h.nivel, mensaje: h.mensaje });
      }
    }
  }
  return resultados;
}

/** Estado calculado del dibujo; independiente del estado administrativo del sitio. */
export function estadoTopologia(catalogo: FichaModelo[], dispositivos: DispositivoDiagrama[], conexiones: ConexionDiagrama[]) {
  const modelos = new Map(catalogo.map(f => [f.id, f]));
  const magnitudes = calcularMagnitudes(catalogo, dispositivos, conexiones);
  const bloqueos = [...validarDiagrama(catalogo, dispositivos, conexiones, {}).values()]
    .filter(resultado => resultado.nivel === 'BLOQUEO').length;
  const apagados = dispositivos.filter(d => {
    const ficha = modelos.get(d.modeloId);
    if (!ficha || ['bateria', 'panel-fv', 'linea-ca', 'linea-cd'].includes(ficha.rol)) return false;
    const requiereEnergia = ficha.puertos.some(p => p.sentido === 'entrada' &&
      ['carga-cd', 'bateria', 'ac', 'poe-in'].includes(p.tipo));
    if (!requiereEnergia) return false;
    const valor = magnitudes.get(d.id);
    return !((valor?.voltajeEntrada ?? 0) > 0 || (valor?.poeEntradaV ?? 0) > 0 || (valor?.voltajeCA ?? 0) > 0);
  }).map(d => d.id);
  const estado = bloqueos ? 'bloqueada' : apagados.length ? 'sin energia' : 'operativa';
  return { estado, bloqueos, apagados };
}

/** Solo fuentes con salida PoE declarada; un inyector pasivo no eleva el voltaje. */
export function fuentesPoeCompatibles(catalogo: FichaModelo[], minimoV: number): FichaModelo[] {
  return catalogo.filter(ficha => ficha.puertos.some(p => p.tipo === 'poe-out' &&
    (typeof p.v === 'number' ? p.v >= minimoV :
      minimoV <= 48 && ['pasivo-48', 'af', 'at', 'bt'].includes(String(p.poe)))));
}
export * from './plantillas';
export * from './posicion-menu';
export * from './rutas';
