import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { evaluarEstados, FichaModeloSchema, type FichaModelo } from '../ficha';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama, type EntradasDiagrama } from './magnitudes';
import { validarDiagrama, validarEnlaceRf } from './motor';
import { estadoEquipos, estadoTopologia, fuentesPoeCompatibles } from '../vista';
import type { Nivel } from './tipos';

const carpeta = resolve(__dirname, '../../../db/catalogo/fichas');
const slugs = {
  force130: 'cambium-epmp-force-130', force4625: 'cambium-epmp-force-4625', epmp3000: 'cambium-epmp-3000',
  hex: 'mikrotik-hex-s-rb760igs', rb4011: 'mikrotik-rb4011igs-rm', rbgpoe: 'mikrotik-rbgpoe',
  tplink: 'router-wisp-tl-wr840n', litebeam: 'ubiquiti-litebeam-m5-23', powerbeam: 'ubiquiti-powerbeam-m2-400',
  pl100: 'bateria-agm-12v-100ah-pl100d12v2', xtra: 'mppt-40a-voc100-xtra4210n',
  panel: 'panel-longi-hi-mo-x10-540w',
} as const;
type Clave = keyof typeof slugs;
const fichas = Object.fromEntries(Object.entries(slugs).map(([clave, slug]) =>
  [clave, FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(carpeta, `${slug}.json`), 'utf8')))])) as Record<Clave, FichaModelo>;

function diagrama(equipos: Record<string, Clave>, enlaces: [string, string, string, string][], entradas: EntradasDiagrama = {}) {
  const dispositivos: DispositivoDiagrama[] = Object.entries(equipos).map(([id, clave]) => ({ id, modeloId: fichas[clave].id }));
  const conexiones: ConexionDiagrama[] = enlaces.map(([desde, puertoDesde, hacia, puertoHacia], i) =>
    ({ id: `c${i + 1}`, desde, puertoDesde, hacia, puertoHacia }));
  return {
    resultados: validarDiagrama(Object.values(fichas), dispositivos, conexiones, entradas),
    magnitudes: calcularMagnitudes(Object.values(fichas), dispositivos, conexiones, entradas),
  };
}

type CasoConexion = [number, string, Record<string, Clave>, [string, string, string, string][], EntradasDiagrama, string, Nivel, string | null];
const conexiones: CasoConexion[] = [
  [1, 'hEX 48 → Force 130', { h: 'hex', f: 'force130' }, [['h', 'eth5', 'f', 'eth0']], { h: { voltajeEntrada: 48 } }, 'c1', 'BLOQUEO', 'POE_VOLTAJE'],
  [2, 'hEX 24 → Force 130', { h: 'hex', f: 'force130' }, [['h', 'eth5', 'f', 'eth0']], { h: { voltajeEntrada: 24 } }, 'c1', 'OK', null],
  [3, 'hEX 24 → Force 4625', { h: 'hex', f: 'force4625' }, [['h', 'eth5', 'f', 'eth0']], { h: { voltajeEntrada: 24 } }, 'c1', 'AVISO', 'POE_INSUFICIENTE'],
  [4, 'hEX 48 → Force 4625', { h: 'hex', f: 'force4625' }, [['h', 'eth5', 'f', 'eth0']], { h: { voltajeEntrada: 48 } }, 'c1', 'OK', null],
  [5, 'PL100 → RBGPOE → LiteBeam', { b: 'pl100', i: 'rbgpoe', l: 'litebeam' },
    [['b', 't-p', 'i', 'dc-p'], ['b', 't-n', 'i', 'dc-n'], ['i', 'poe', 'l', 'eth0']], {}, 'c3', 'AVISO', 'POE_INSUFICIENTE'],
  [6, 'RB4011 48 → PowerBeam', { r: 'rb4011', p: 'powerbeam' }, [['r', 'eth10', 'p', 'eth0']], { r: { voltajeEntrada: 48 } }, 'c1', 'BLOQUEO', 'POE_VOLTAJE'],
  [7, 'dos fuentes PoE', { a: 'rb4011', b: 'rb4011' }, [['a', 'eth10', 'b', 'eth10']], {}, 'c1', 'BLOQUEO', 'POE_DOS_FUENTES'],
  [8, 'RBGPOE → WAN sin PoE', { i: 'rbgpoe', t: 'tplink' }, [['i', 'poe', 't', 'wan']], {}, 'c1', 'BLOQUEO', 'POE_A_PUERTO_SIN_POE'],
  [9, 'RBGPOE → consola sin PoE', { i: 'rbgpoe', r: 'rb4011' }, [['i', 'poe', 'r', 'serial']], {}, 'c1', 'BLOQUEO', 'POE_A_PUERTO_SIN_POE'],
  [10, 'RB4011 48 → hEX S', { r: 'rb4011', h: 'hex' }, [['r', 'eth10', 'h', 'eth1']], { r: { voltajeEntrada: 48 } }, 'c1', 'OK', null],
  [11, 'PoE propagado dos saltos', { r: 'rb4011', h: 'hex', f: 'force130' },
    [['r', 'eth10', 'h', 'eth1'], ['h', 'eth5', 'f', 'eth0']], { r: { voltajeEntrada: 48 } }, 'c2', 'BLOQUEO', 'POE_VOLTAJE'],
  [12, 'panel → XTRA → TL-WR840N', { b: 'pl100', x: 'xtra', t: 'tplink', p: 'panel' },
    [['b', 't-p', 'x', 'bat-p'], ['b', 't-n', 'x', 'bat-n'], ['x', 'out-p', 't', 'dc-p'], ['x', 'out-n', 't', 'dc-n'],
      ['p', 'pv-p', 'x', 'pv-p'], ['p', 'pv-n', 'x', 'pv-n']],
    { b: { voltajeBateria: 12.8 } }, 'c3', 'AVISO', 'CONECTOR_ADAPTADOR'],
];

describe('nueve fichas reales de red y reglas PoE', () => {
  test('las nueve fichas de red validan sin perder campos', () => {
    for (const clave of Object.keys(slugs).filter(clave => clave !== 'pl100' && clave !== 'xtra') as Clave[]) {
      expect(fichas[clave].id).toBe(slugs[clave]);
    }
    expect(fichas.hex.puertos.find(p => p.id === 'eth5')?.poeDe).toEqual(['dc-p', 'eth1']);
    expect(fichas.force130.rf?.modo).toBe('SM');
  });

  test.each(conexiones)('%i. %s', (numero, _nombre, equipos, enlaces, entradas, id, nivel, codigo) => {
    const { resultados, magnitudes } = diagrama(equipos, enlaces, entradas);
    expect(resultados.get(id)?.nivel).toBe(nivel);
    if (codigo) expect(resultados.get(id)?.hallazgos.map(h => h.codigo)).toContain(codigo);
    else expect(resultados.get(id)?.hallazgos).toEqual([]);
    if (numero === 2) {
      expect(magnitudes.get('f')?.poeEntradaV).toBe(24);
      expect(evaluarEstados(fichas.force130, { conectados: new Set(['eth0']), magnitudes: magnitudes.get('f') ?? {} }).leds.eth).toBe('rojo');
    }
    if (numero === 4) expect(magnitudes.get('f')?.poeEntradaV).toBe(48);
    if (numero === 5) expect(resultados.get('c1')?.hallazgos.map(h => h.codigo)).toContain('CONECTOR_ADAPTADOR');
    if (numero === 10) expect(magnitudes.get('h')?.poeEntradaV).toBe(48);
    if (numero === 11) expect(magnitudes.get('f')?.poeEntradaV).toBe(48);
    if (numero === 12) {
      expect(magnitudes.get('t')?.voltajeEntrada).toBe(12.8);
      expect(evaluarEstados(fichas.tplink, { conectados: new Set(['dc-p', 'dc-n']), magnitudes: magnitudes.get('t') ?? {} }).alarmas)
        .toEqual(expect.arrayContaining([expect.objectContaining({ nivel: 'AVISO' })]));
    }
  });

  test('un ciclo PoE no causa recursión infinita', () => {
    const { magnitudes } = diagrama({ a: 'hex', b: 'hex' }, [['a', 'eth5', 'b', 'eth1'], ['b', 'eth5', 'a', 'eth1']]);
    expect(magnitudes.get('a')?.poeEntradaV).toBe(0);
    expect(magnitudes.get('b')?.poeEntradaV).toBe(0);
  });

  test('18. hEX S alimentado por jack usa ether1 como datos; Force 130 sin PoE sigue sin encender', () => {
    const { resultados, magnitudes } = diagrama(
      { b: 'pl100', h: 'hex', t: 'tplink', f: 'force130', x: 'xtra', p: 'panel' },
      [['b', 't-p', 'h', 'dc-p'], ['b', 't-n', 'h', 'dc-n'],
        ['h', 'eth1', 't', 'lan1'], ['h', 'eth2', 'f', 'eth0'],
        ['x', 'bat-p', 'b', 't-p'], ['x', 'bat-n', 'b', 't-n'], ['p', 'pv-p', 'x', 'pv-p'], ['p', 'pv-n', 'x', 'pv-n']],
    );
    expect(magnitudes.get('h')?.voltajeEntrada).toBe(12);
    expect(resultados.get('c3')).toEqual({ nivel: 'OK', hallazgos: [] });
    expect(resultados.get('c4')).toMatchObject({ nivel: 'AVISO', hallazgos: [{ codigo: 'POE_INSUFICIENTE' }] });
    expect(magnitudes.get('f')?.poeEntradaV).toBe(0);
  });

  test('un solo polo no energiza el hEX S ni un inyector PoE pasivo', () => {
    const dispositivos = [
      { id: 'b', modeloId: fichas.pl100.id },
      { id: 'h', modeloId: fichas.hex.id },
      { id: 'i', modeloId: fichas.rbgpoe.id },
      { id: 'f', modeloId: fichas.force130.id },
    ];
    const conexiones = [
      { id: 'positivo-h', desde: 'b', puertoDesde: 't-p', hacia: 'h', puertoHacia: 'dc-p' },
      { id: 'positivo-i', desde: 'b', puertoDesde: 't-p', hacia: 'i', puertoHacia: 'dc-p' },
      { id: 'poe', desde: 'i', puertoDesde: 'poe', hacia: 'f', puertoHacia: 'eth0' },
    ];
    const magnitudes = calcularMagnitudes(Object.values(fichas), dispositivos, conexiones);
    expect(magnitudes.get('h')?.voltajeEntrada).toBeUndefined();
    expect(magnitudes.get('i')?.voltajeEntrada).toBeUndefined();
    expect(magnitudes.get('f')?.poeEntradaV).toBe(0);
    expect(estadoEquipos(Object.values(fichas), dispositivos, conexiones).get('h')?.alarmas)
      .toEqual(expect.arrayContaining([expect.objectContaining({ mensaje: expect.stringContaining('Circuito incompleto') })]));
  });

  test('la inversión de polaridad aparece también en la tarjeta del equipo afectado', () => {
    const dispositivos = [{ id: 'b', modeloId: fichas.pl100.id }, { id: 'h', modeloId: fichas.hex.id }];
    const conexiones = [{ id: 'mal', desde: 'b', puertoDesde: 't-p', hacia: 'h', puertoHacia: 'dc-n' }];
    expect(estadoEquipos(Object.values(fichas), dispositivos, conexiones).get('h')?.alarmas)
      .toEqual(expect.arrayContaining([expect.objectContaining({ mensaje: expect.stringContaining('Polaridad invertida') })]));
  });

  test('el estado de topología no es operativo con bloqueos o equipos apagados', () => {
    const dispositivos = [{ id: 'b', modeloId: fichas.pl100.id }, { id: 'h', modeloId: fichas.hex.id }];
    expect(estadoTopologia(Object.values(fichas), dispositivos, [])).toMatchObject({ estado: 'sin energia', apagados: ['h'] });
    const conexiones = [{ id: 'mal', desde: 'b', puertoDesde: 't-p', hacia: 'h', puertoHacia: 'dc-n' }];
    expect(estadoTopologia(Object.values(fichas), dispositivos, conexiones)).toMatchObject({ estado: 'bloqueada', bloqueos: 1 });
  });

  test('no anuncia enlace de datos cuando el origen PoE está apagado', () => {
    const { resultados } = diagrama({ h: 'hex', f: 'force130' }, [['h', 'eth2', 'f', 'eth0']]);
    const texto = resultados.get('c1')?.hallazgos.find(h => h.codigo === 'POE_INSUFICIENTE')?.mensaje;
    expect(texto).toContain('origen está apagado');
    expect(texto).not.toContain('Hay enlace de datos');
  });

  test('RBGPoE no se recomienda como elevador de 12 a 48–56 V', () => {
    expect(fuentesPoeCompatibles(Object.values(fichas), 48).map(f => f.id)).not.toContain(fichas.rbgpoe.id);
    expect(fuentesPoeCompatibles(Object.values(fichas), 56)).toEqual([]);
  });
});

type CasoRf = [number, string, Clave, Clave, Nivel, string[]];
const rf: CasoRf[] = [
  [13, 'Force 130 ↔ ePMP 3000', 'force130', 'epmp3000', 'OK', []],
  [14, 'Force 4625 ↔ ePMP 3000', 'force4625', 'epmp3000', 'AVISO', ['RF_PROTOCOLO']],
  [15, 'LiteBeam ↔ ePMP 3000', 'litebeam', 'epmp3000', 'AVISO', ['RF_PROTOCOLO']],
  [16, 'LiteBeam ↔ PowerBeam', 'litebeam', 'powerbeam', 'AVISO', ['RF_BANDA']],
  [17, 'Force 130 ↔ Force 4625', 'force130', 'force4625', 'AVISO', ['RF_MODO']],
];
test.each(rf)('%i. %s', (_numero, _nombre, a, b, nivel, codigos) => {
  const resultado = validarEnlaceRf(fichas[a], fichas[b]);
  expect(resultado.nivel).toBe(nivel);
  for (const codigo of codigos) expect(resultado.hallazgos.map(h => h.codigo)).toContain(codigo);
});
