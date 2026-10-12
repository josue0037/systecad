import type { FichaModelo } from '../ficha';
import type { ConexionDiagrama, DispositivoDiagrama, EntradasDiagrama } from './magnitudes';

type Puerto = FichaModelo['puertos'][number];
export type OrigenEnergia = 'CFE' | 'bateria' | 'solar' | 'inversor';
export interface SenalEnergia { tipo: 'CA' | 'CD'; voltaje: number; origen: OrigenEnergia }
export interface EnergiaEquipo { voltajeCA?: number; voltajeEntrada?: number; poeEntradaV?: number; origen?: OrigenEnergia }
export interface EnergiaGrafo {
  equipos: Map<string, EnergiaEquipo>;
  voltajeSalida: (equipoId: string, puertoId: string) => number | undefined;
  /** De dónde se recarga una batería, o undefined si nada la sostiene. */
  cargaBateria: (equipoId: string) => OrigenEnergia | undefined;
  senalSalida: (equipoId: string, puertoId: string) => SenalEnergia | undefined;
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
  const activosOrigen = new Set<string>();
  const admite = (p: Puerto, voltaje: number) => {
    const minimo = typeof p.v === 'number' ? p.v : Array.isArray(p.v) ? Math.min(...p.v) : undefined;
    const maximo = p.vmax ?? (typeof p.v === 'number' ? p.v : Array.isArray(p.v) ? Math.max(...p.v) : undefined);
    return (minimo === undefined || voltaje >= minimo) && (maximo === undefined || voltaje <= maximo);
  };

  function entrada(id: string, port: string): number | undefined {
    const local = puerto(id, port);
    if (!local) return undefined;
    for (const otro of vecinos.get(`${id}:${port}`) ?? []) {
      const remoto = puerto(otro.equipoId, otro.puertoId);
      if (!remoto || remoto.sentido !== 'salida' ||
        !(remoto.tipo === local.tipo || (remoto.tipo === 'poe-out' && local.tipo === 'poe-in'))) continue;
      const valor = salida(otro.equipoId, otro.puertoId);
      if (valor !== undefined && admite(local, valor)) return valor;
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
      const local = puerto(id, positivo);
      if (v !== undefined && salida(par.equipoId, par.puertoId) === v && (!local || admite(local, v))) return v;
    }
    return undefined;
  }

  /** Par +/− de `id` conectado a un mismo equipo vecino que cumple `acepta`. */
  function vecinoDelPar(id: string, positivo: string, negativo: string,
    acepta: (equipoId: string, puertoP: string, puertoN: string) => boolean): string | undefined {
    const negativos = vecinos.get(`${id}:${negativo}`) ?? [];
    for (const p of vecinos.get(`${id}:${positivo}`) ?? []) {
      const n = negativos.find(item => item.equipoId === p.equipoId);
      if (n && acepta(p.equipoId, p.puertoId, n.puertoId)) return p.equipoId;
    }
    return undefined;
  }

  /** El controlador recibe sol: sus dos bornes PV llegan a un panel con la polaridad correcta. */
  const panelCompleto = (controladorId: string) => (['pv-p', 'pv-n'] as const).every(borne =>
    (vecinos.get(`${controladorId}:${borne}`) ?? []).some(otro => ficha(otro.equipoId)?.rol === 'panel-fv' &&
      puerto(otro.equipoId, otro.puertoId)?.polaridad === (borne === 'pv-p' ? '+' : '-')));

  const cargas = new Map<string, OrigenEnergia | undefined>();
  const revisando = new Set<string>();
  /**
   * Una batería solo entrega energía de forma sostenida si algo la recarga:
   * panel → controlador → batería, cargador con CA, u otra batería del banco
   * que sí se recarga. Sin eso se descarga y el controlador corta la salida
   * por bajo voltaje (LVD), así que en el diagrama cuenta como sin energía.
   */
  function cargaBateria(id: string): OrigenEnergia | undefined {
    if (cargas.has(id)) return cargas.get(id);
    if (revisando.has(id) || ficha(id)?.rol !== 'bateria') return undefined;
    revisando.add(id);
    let origen: OrigenEnergia | undefined;
    if (vecinoDelPar(id, 't-p', 't-n', (otro, p, n) =>
      ficha(otro)?.rol === 'controlador-mppt' && p === 'bat-p' && n === 'bat-n' && panelCompleto(otro))) origen = 'solar';
    if (!origen && vecinoDelPar(id, 't-p', 't-n', (otro, p, n) => {
      const ca = ficha(otro)?.puertos.find(item => item.tipo === 'ac' && item.sentido === 'entrada');
      return ficha(otro)?.rol === 'cargador' && p === 'out-p' && n === 'out-n' && !!ca && entrada(otro, ca.id) !== undefined;
    })) origen = 'bateria';
    if (!origen) {
      const hermana = vecinoDelPar(id, 't-p', 't-n', (otro, p, n) =>
        ficha(otro)?.rol === 'bateria' && p === 't-p' && n === 't-n' && cargaBateria(otro) !== undefined);
      if (hermana) origen = cargaBateria(hermana);
    }
    revisando.delete(id);
    cargas.set(id, origen);
    return origen;
  }

  function salida(id: string, port: string): number | undefined {
    const key = `${id}:${port}`;
    if (memo.has(key)) return memo.get(key);
    if (activos.has(key)) return undefined;
    activos.add(key);
    const modelo = ficha(id), p = puerto(id, port);
    let valor: number | undefined;
    if (modelo && p && (p.sentido === 'salida' || (modelo.rol === 'bateria' && p.sentido === 'bidireccional'))) {
      switch (modelo.rol) {
        case 'linea-ca': valor = ajuste(id, p.ajusteV ?? 'voltaje'); break;
        // La línea CD reparte lo que recibe de una fuente real; no genera energía.
        case 'linea-cd': valor = parCompleto(id, 'in-p', 'in-n'); break;
        case 'bateria': valor = cargaBateria(id) ? entradas[id]?.voltajeBateria ?? escalar(p.v) : undefined; break;
        case 'toma': valor = p.tipo === 'ac' ? entrada(id, 'ac-in') : parCompleto(id, 'in-p', 'in-n'); break;
        case 'eliminador': valor = entrada(id, 'ac-in') ? (p.ajusteV ? ajuste(id, p.ajusteV) : escalar(p.v)) : undefined; break;
        case 'inyector-fuente': valor = entrada(id, 'ac-in') ? (p.ajusteV ? ajuste(id, p.ajusteV) : escalar(p.v)) : undefined; break;
        case 'convertidor-cd': {
          const vin = parCompleto(id, 'in-p', 'in-n');
          const esperado = puerto(id, 'in-p')?.v;
          valor = vin !== undefined && (typeof esperado !== 'number' || Math.abs(vin - esperado) <= 2) ? escalar(p.v) : undefined;
          break;
        }
        case 'controlador-mppt': valor = port.startsWith('out-') ? parCompleto(id, 'bat-p', 'bat-n') : undefined; break;
        case 'inversor': valor = parCompleto(id, 'dc-p', 'dc-n') ? escalar(p.v) : undefined; break;
      }
    }
    activos.delete(key);
    memo.set(key, valor);
    return valor;
  }

  function origenEntrada(id: string, port: string): OrigenEnergia | undefined {
    for (const otro of vecinos.get(`${id}:${port}`) ?? []) {
      const remoto = puerto(otro.equipoId, otro.puertoId);
      if (remoto && (remoto.sentido === 'salida' || ficha(otro.equipoId)?.rol === 'bateria')) {
        const senal = senalSalida(otro.equipoId, otro.puertoId);
        if (senal) return senal.origen;
      }
    }
    return undefined;
  }

  function senalSalida(id: string, port: string): SenalEnergia | undefined {
    const p = puerto(id, port), modelo = ficha(id), voltaje = salida(id, port);
    if (!p || !modelo || voltaje === undefined) return undefined;
    const key = `${id}:${port}`;
    if (activosOrigen.has(key)) return undefined;
    activosOrigen.add(key);
    const origen: OrigenEnergia | undefined = modelo.rol === 'linea-ca' ? 'CFE'
        : modelo.rol === 'bateria' ? cargaBateria(id) : modelo.rol === 'inversor' ? 'inversor'
          : origenEntrada(id, (modelo.rol === 'controlador-mppt' ? 'bat-p' : undefined) ??
              modelo.puertos.find(item => item.sentido === 'entrada' && item.tipo === 'ac')?.id ??
              modelo.puertos.find(item => item.sentido === 'entrada' && item.polaridad === '+')?.id ?? '');
    activosOrigen.delete(key);
    return origen ? { tipo: p.tipo === 'ac' ? 'CA' : 'CD', voltaje, origen } : undefined;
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
    const origen = ca ? origenEntrada(instance.id, ca.id) : dc ? origenEntrada(instance.id, dc.id)
      : poe ? origenEntrada(instance.id, poe.id) : modelo?.rol === 'linea-ca' ? 'CFE'
        : modelo?.rol === 'bateria' ? cargaBateria(instance.id) : undefined;
    equipos.set(instance.id, { ...(voltajeCA !== undefined ? { voltajeCA } : {}),
      ...(voltajeEntrada !== undefined ? { voltajeEntrada } : {}),
      ...(poeEntradaV !== undefined ? { poeEntradaV } : {}),
      ...(origen ? { origen: origen as OrigenEnergia } : {}) });
  }
  return { equipos, voltajeSalida: salida, senalSalida, cargaBateria };
}
