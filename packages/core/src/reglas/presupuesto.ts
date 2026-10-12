import type { FichaModelo } from '../ficha';
import type { ConexionDiagrama, DispositivoDiagrama } from './magnitudes';
import { resolverEnergia } from './energia';

export interface Presupuesto { usadaW: number; disponibleW?: number; voltajeV?: number; origen?: string }

/** Suma cargas nominales una sola vez por equipo, incluso con pares de cables CD. */
export function calcularPresupuestos(catalogo: FichaModelo[], dispositivos: DispositivoDiagrama[], conexiones: ConexionDiagrama[]) {
  const modelos = new Map(catalogo.map(f => [f.id, f]));
  const instancias = new Map(dispositivos.map(d => [d.id, d]));
  const ficha = (id: string) => modelos.get(instancias.get(id)?.modeloId ?? '');
  const hijos = new Map<string, Set<string>>();
  for (const c of conexiones) {
    const a = ficha(c.desde)?.puertos.find(p => p.id === c.puertoDesde);
    const b = ficha(c.hacia)?.puertos.find(p => p.id === c.puertoHacia);
    const fuente = a?.sentido === 'salida' && b?.sentido === 'entrada' ? c.desde
      : b?.sentido === 'salida' && a?.sentido === 'entrada' ? c.hacia : undefined;
    const destino = fuente === c.desde ? c.hacia : c.desde;
    if (fuente) hijos.set(fuente, new Set([...(hijos.get(fuente) ?? []), destino]));
  }
  const activos = new Set<string>();
  function cargas(id: string, vistos: Set<string>): number {
    if (vistos.has(id) || activos.has(id)) return 0;
    activos.add(id);
    vistos.add(id);
    const modelo = ficha(id);
    const valor = modelo?.potenciaW ?? [...(hijos.get(id) ?? [])].reduce((suma, hijo) => suma + cargas(hijo, vistos), 0);
    activos.delete(id);
    return valor;
  }
  const energia = resolverEnergia(catalogo, dispositivos, conexiones);
  const resultados = new Map<string, Presupuesto>();
  for (const d of dispositivos) {
    const modelo = ficha(d.id);
    if (!modelo || !hijos.has(d.id)) continue;
    const primerPuerto = modelo.puertos.find(p => p.sentido === 'salida' && ['ac', 'carga-cd', 'poe-out'].includes(p.tipo));
    const voltajeV = primerPuerto && energia.voltajeSalida(d.id, primerPuerto.id);
    const entrada = modelo.puertos.find(p => p.sentido === 'entrada' && p.imax !== undefined);
    const capacidadA = entrada?.imax ?? primerPuerto?.imax;
    const usadaW = [...(hijos.get(d.id) ?? [])].reduce((suma, hijo) => suma + cargas(hijo, new Set()), 0);
    resultados.set(d.id, { usadaW,
      ...(voltajeV !== undefined ? { voltajeV } : {}),
      ...(voltajeV !== undefined && capacidadA !== undefined ? { disponibleW: voltajeV * capacidadA } : {}) });
  }
  return resultados;
}
