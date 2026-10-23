import type { FichaModelo, Magnitud } from '../ficha';
import { resolverEnergia } from './energia';

export interface DispositivoDiagrama { id: string; modeloId: string; ajustes?: Record<string, string> }
export interface ConexionDiagrama { id: string; desde: string; puertoDesde: string; hacia: string; puertoHacia: string }
export type EntradasDiagrama = Record<string, Partial<Record<Magnitud, number>>>;
export type MagnitudesDiagrama = Partial<Record<Magnitud, number>>;

export function calcularMagnitudes(
  catalogo: FichaModelo[],
  dispositivos: DispositivoDiagrama[],
  conexiones: ConexionDiagrama[],
  entradas: EntradasDiagrama = {},
): Map<string, MagnitudesDiagrama> {
  const modelos = new Map(catalogo.map(modelo => [modelo.id, modelo]));
  const equipos = new Map(dispositivos.map(equipo => [equipo.id, modelos.get(equipo.modeloId)]));
  const vecinos = new Map<string, { equipoId: string; puertoId: string }[]>();
  for (const conexion of conexiones) {
    const a = `${conexion.desde}:${conexion.puertoDesde}`;
    const b = `${conexion.hacia}:${conexion.puertoHacia}`;
    vecinos.set(a, [...(vecinos.get(a) ?? []), { equipoId: conexion.hacia, puertoId: conexion.puertoHacia }]);
    vecinos.set(b, [...(vecinos.get(b) ?? []), { equipoId: conexion.desde, puertoId: conexion.puertoDesde }]);
  }
  const vecino = (equipoId: string, puertoId: string) => vecinos.get(`${equipoId}:${puertoId}`)?.[0];
  const conectado = (equipoId: string, puertoId: string) => vecinos.has(`${equipoId}:${puertoId}`);
  const activos = new Set<string>();
  const voltajes = new Map<string, number | undefined>();
  const poes = new Map<string, number>();

  const energia = resolverEnergia(catalogo, dispositivos, conexiones, entradas);

  function voltaje(equipoId: string): number | undefined {
    if (voltajes.has(equipoId)) return voltajes.get(equipoId);
    const clave = `V:${equipoId}`;
    if (activos.has(clave)) return undefined;
    activos.add(clave);
    const modelo = equipos.get(equipoId);
    let valor: number | undefined;
    if (modelo?.rol === 'bateria') {
      const v = modelo.puertos.find(p => p.id === 't-p')?.v;
      valor = entradas[equipoId]?.voltajeBateria ?? (typeof v === 'number' ? v : undefined);
    } else if (modelo) {
      for (const idPuerto of ['dc-p', 'bat-p']) {
        if (!modelo.puertos.some(p => p.id === idPuerto)) continue;
        const otro = vecino(equipoId, idPuerto);
        const negativo = vecino(equipoId, idPuerto.replace(/-p$/, '-n'));
        if (!otro || !negativo || negativo.equipoId !== otro.equipoId) continue;
        const fuente = otro && equipos.get(otro.equipoId);
        // La batería enciende al controlador que la mide, pero solo sostiene cargas si algo la recarga.
        if (fuente?.rol === 'bateria' && otro.puertoId === 't-p' && negativo.puertoId === 't-n')
          valor = energia.cargaBateria(otro.equipoId) ? voltaje(otro.equipoId) : undefined;
        else if (fuente?.rol === 'controlador-mppt' && otro.puertoId === 'out-p' && negativo.puertoId === 'out-n') valor = voltaje(otro.equipoId);
        if (valor !== undefined) break;
      }
      valor ??= entradas[equipoId]?.voltajeEntrada;
    }
    activos.delete(clave);
    voltajes.set(equipoId, valor);
    return valor;
  }

  function poe(equipoId: string): number {
    if (poes.has(equipoId)) return poes.get(equipoId)!;
    const clave = `P:${equipoId}`;
    if (activos.has(clave)) return 0;
    activos.add(clave);
    const modelo = equipos.get(equipoId);
    let valor = entradas[equipoId]?.poeEntradaV ?? 0;
    if (modelo) {
      for (const puerto of modelo.puertos.filter(p => p.tipo === 'poe-in')) {
        const otro = vecino(equipoId, puerto.id);
        if (!otro) continue;
        const fuente = equipos.get(otro.equipoId)?.puertos.find(p => p.id === otro.puertoId);
        if (fuente?.tipo !== 'poe-out') { valor = 0; continue; }
        const modo = fuente.poe;
        if (modo === 'pasivo') {
          const puertosFuente = fuente.poeDe ?? [];
          const ordenados = [...puertosFuente].sort((a, b) => Number(conectado(otro.equipoId, b)) - Number(conectado(otro.equipoId, a)));
          valor = ordenados.map(id => {
            const entrada = equipos.get(otro.equipoId)?.puertos.find(p => p.id === id);
            // El voltaje que pasa por PoE pasivo es el que recibe el equipo, venga de batería o de su eliminador.
            return entrada?.tipo === 'poe-in' ? poe(otro.equipoId)
              : energia.equipos.get(otro.equipoId)?.voltajeEntrada ?? voltaje(otro.equipoId);
          }).find(v => v !== undefined && v > 0) ?? 0;
        } else if (modo === 'pasivo-24') valor = 24;
        else if (modo === 'pasivo-48') valor = 48;
        else if (modo === 'af' || modo === 'at' || modo === 'bt') {
          const aceptados = Array.isArray(puerto.poe) ? puerto.poe : [puerto.poe];
          valor = aceptados.includes(modo) ? 48 : 0;
        } else valor = 0;
        break;
      }
    }
    activos.delete(clave);
    poes.set(equipoId, valor);
    return valor;
  }

  /** Protección FV en medio (pastilla de CD): entra por pv-p/pv-n y sale por out-p/out-n sin cambiar el voltaje. */
  const esPasoFv = (id: string) => equipos.get(id)?.puertos.some(p => p.id === 'out-p' && p.tipo === 'FV') ?? false;
  /** Voc del arreglo en la entrada FV: suma los paneles encadenados en serie (− de uno al + del siguiente). */
  function vocArreglo(equipoId: string, visitados = new Set<string>()): number | undefined {
    let mayor: number | undefined;
    visitados.add(equipoId);
    for (const inicio of vecinos.get(`${equipoId}:pv-p`) ?? []) {
      if (inicio.puertoId === 'out-p' && esPasoFv(inicio.equipoId) && !visitados.has(inicio.equipoId)) {
        const voc = vocArreglo(inicio.equipoId, visitados);
        if (voc !== undefined) mayor = Math.max(mayor ?? 0, voc);
        continue;
      }
      const vistos = new Set<string>();
      let actual: { equipoId: string; puertoId: string } | undefined = inicio;
      let suma = 0;
      while (actual && actual.puertoId === 'pv-p' && equipos.get(actual.equipoId)?.rol === 'panel-fv' && !vistos.has(actual.equipoId)) {
        vistos.add(actual.equipoId);
        const panel: string = actual.equipoId;
        suma += equipos.get(panel)?.puertos.find(p => p.id === 'pv-p')?.voc ?? 0;
        actual = (vecinos.get(`${panel}:pv-n`) ?? []).find(v => v.puertoId === 'pv-p' && equipos.get(v.equipoId)?.rol === 'panel-fv');
      }
      if (suma > 0) mayor = Math.max(mayor ?? 0, suma);
    }
    return mayor;
  }

  const resultados = new Map<string, MagnitudesDiagrama>();
  for (const equipo of dispositivos) {
    const modelo = equipos.get(equipo.id);
    const magnitudes: MagnitudesDiagrama = { ...entradas[equipo.id] };
    if (modelo?.puertos.some(p => p.id === 'pv-p' && p.tipo === 'FV' && p.sentido === 'entrada')) {
      const voc = vocArreglo(equipo.id);
      if (voc !== undefined) magnitudes.vocEntrada ??= Number(voc.toFixed(2));
    }
    const v = voltaje(equipo.id);
    if (v !== undefined && modelo?.rol !== 'bateria') magnitudes.voltajeEntrada = v;
    if (modelo?.rol === 'bateria' && v !== undefined) magnitudes.voltajeBateria = v;
    if (modelo?.puertos.some(p => p.tipo === 'poe-in')) magnitudes.poeEntradaV = poe(equipo.id);
    const energiaNueva = energia.equipos.get(equipo.id);
    if (energiaNueva?.voltajeCA !== undefined) magnitudes.voltajeCA = energiaNueva.voltajeCA;
    if (energiaNueva?.voltajeEntrada !== undefined) magnitudes.voltajeEntrada = energiaNueva.voltajeEntrada;
    if (modelo?.puertos.some(p => p.tipo === 'poe-in') && conexiones.some(c =>
      (c.desde === equipo.id && equipos.get(c.hacia)?.rol === 'inyector-fuente') ||
      (c.hacia === equipo.id && equipos.get(c.desde)?.rol === 'inyector-fuente'))) {
      magnitudes.poeEntradaV = energiaNueva?.poeEntradaV ?? 0;
    } else if (energiaNueva?.poeEntradaV !== undefined) magnitudes.poeEntradaV = energiaNueva.poeEntradaV;
    const entradaCd = modelo?.puertos.find(p => p.sentido === 'entrada' && p.polaridad === '+');
    const minimoCd = typeof entradaCd?.v === 'number' ? entradaCd.v
      : Array.isArray(entradaCd?.v) ? Math.min(...entradaCd.v) : undefined;
    if (minimoCd !== undefined && magnitudes.voltajeEntrada !== undefined && magnitudes.voltajeEntrada < minimoCd)
      magnitudes.voltajeEntrada = undefined;
    resultados.set(equipo.id, magnitudes);
  }
  return resultados;
}
