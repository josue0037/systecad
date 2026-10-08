import type { FichaModelo } from '../ficha';
import type { ConexionDiagrama, DispositivoDiagrama, EntradasDiagrama } from './magnitudes';

type Puerto = FichaModelo['puertos'][number];
export interface EnergiaEquipo { voltajeCA?: number; voltajeEntrada?: number; poeEntradaV?: number }
export interface EnergiaGrafo {
  equipos: Map<string, EnergiaEquipo>;
  voltajeSalida: (equipoId: string, puertoId: string) => number | undefined;
}

const numero = (valor: unknown) => typeof valor === 'number' && Number.isFinite(valor) ? valor : undefined;
const escalar = (valor: Puerto['v']) => typeof valor === 'number' ? valor : undefined;

export function resolverEnergia(
  catalogo: FichaModelo[], dispositivos: DispositivoDiagrama[], conexiones: ConexionDiagrama[], entradas: EntradasDiagrama = {},
): EnergiaGrafo {
  const modelos = new Map(catalogo.map(ficha => [ficha.id, ficha]));
  const instancias = new Map(dispositivos.map(item => [item.id, item]));
  const vecinos = new Map<string, { equipoId: string; puertoId: string }[]>();
  for (const c of conexiones) {
    const a = `${c.desde}:${c.puertoDesde}`, b = `${c.hacia}:${c.puertoHacia}`;
    vecinos.set(a, [...(vecinos.get(a) ?? []), { equipoId: c.hacia, puertoId: c.puertoHacia }]);
    vecinos.set(b, [...(vecinos.get(b) ?? []), { equipoId: c.desde, puertoId: c.puertoDesde }]);
  }
  const ficha = (id: string) => modelos.get(instancias.get(id)?.modeloId ?? '');
  const puerto = (id: string, port: string) => ficha(id)?.puertos.find(p => p.id === port);
  const ajuste = (id: string, clave: string) => {
    const instance = instancias.get(id), definicion = ficha(id)?.ajustes?.find(item => item.id === clave);
    return numero(Number(instance?.ajustes?.[clave] ?? definicion?.defecto));
  };
  const memo = new Map<string, number | undefined>();
  const activos = new Set<string>();

  function entrada(id: string, port: string): number | undefined {
    const local = puerto(id, port);
    if (!local) return undefined;
    for (const otro of vecinos.get(`${id}:${port}`) ?? []) {
      const remoto = puerto(otro.equipoId, otro.puertoId);
      if (!remoto || remoto.sentido !== 'salida' ||
        !(remoto.tipo === local.tipo || (remoto.tipo === 'poe-out' && local.tipo === 'poe-in'))) continue;
      const valor = salida(otro.equipoId, otro.puertoId);
      if (valor !== undefined) return valor;
    }
    return undefined;
  }

  function parCompleto(id: string, positivo: string, negativo: string): number | undefined {
    const positivos = vecinos.get(`${id}:${positivo}`) ?? [];
    const negativos = vecinos.get(`${id}:${negativo}`) ?? [];
    for (const p of positivos) {
      const par = negativos.find(n => n.equipoId === p.equipoId &&
        puerto(n.equipoId, n.puertoId)?.polaridad === '-');
      if (!par || puerto(p.equipoId, p.puertoId)?.polaridad !== '+') continue;
      const v = salida(p.equipoId, p.puertoId);
      if (v !== undefined && salida(par.equipoId, par.puertoId) === v) return v;
    }
    return undefined;
  }

  function salida(id: string, port: string): number | undefined {
    const key = `${id}:${port}`;
    if (memo.has(key)) return memo.get(key);
    if (activos.has(key)) return undefined;
    activos.add(key);
    const modelo = ficha(id), p = puerto(id, port);
    let valor: number | undefined;
    if (modelo && p?.sentido === 'salida') {
      switch (modelo.rol) {
        case 'linea-ca':
        case 'linea-cd': valor = ajuste(id, p.ajusteV ?? 'voltaje'); break;
        case 'bateria': valor = entradas[id]?.voltajeBateria ?? escalar(p.v); break;
        case 'toma': valor = p.tipo === 'ac' ? entrada(id, 'ac-in') : parCompleto(id, 'in-p', 'in-n'); break;
        case 'eliminador': valor = entrada(id, 'ac-in') ? (p.ajusteV ? ajuste(id, p.ajusteV) : escalar(p.v)) : undefined; break;
        case 'inyector-fuente': valor = entrada(id, 'ac-in') ? (p.ajusteV ? ajuste(id, p.ajusteV) : escalar(p.v)) : undefined; break;
        case 'convertidor-cd': {
          const vin = parCompleto(id, 'in-p', 'in-n');
          const esperado = puerto(id, 'in-p')?.v;
          valor = vin !== undefined && (typeof esperado !== 'number' || Math.abs(vin - esperado) <= 2) ? escalar(p.v) : undefined;
          break;
        }
        case 'inversor': valor = parCompleto(id, 'dc-p', 'dc-n') ? escalar(p.v) : undefined; break;
      }
    }
    activos.delete(key);
    memo.set(key, valor);
    return valor;
  }

  const equipos = new Map<string, EnergiaEquipo>();
  for (const instance of dispositivos) {
    const modelo = ficha(instance.id);
    const ca = modelo?.puertos.find(p => p.tipo === 'ac' && p.sentido === 'entrada');
    const dc = modelo?.puertos.find(p => p.polaridad === '+' && p.sentido === 'entrada' &&
      ['carga-cd', 'bateria'].includes(p.tipo));
    const poe = modelo?.puertos.find(p => p.tipo === 'poe-in');
    const voltajeCA = ca ? entrada(instance.id, ca.id) : modelo?.rol === 'linea-ca' ? ajuste(instance.id, 'voltaje') : undefined;
    const voltajeEntrada = dc ? parCompleto(instance.id, dc.id, dc.id.replace(/-p$/, '-n')) : undefined;
    const poeEntradaV = poe ? entrada(instance.id, poe.id) : undefined;
    equipos.set(instance.id, { ...(voltajeCA !== undefined ? { voltajeCA } : {}),
      ...(voltajeEntrada !== undefined ? { voltajeEntrada } : {}),
      ...(poeEntradaV !== undefined ? { poeEntradaV } : {}) });
  }
  return { equipos, voltajeSalida: salida };
}
