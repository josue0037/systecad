import { CATALOGO_PILOTO } from './__fixtures__/catalogo-piloto';
import { FICHA_TRACER4210AN } from './__fixtures__/ficha-tracer4210an';
import { FichaModeloSchema, cumpleCondicion, evaluarEstados } from './ficha';

describe('FichaModeloSchema', () => {
  test('acepta las siete fichas del piloto y Tracer', () => {
    for (const ficha of [...CATALOGO_PILOTO, FICHA_TRACER4210AN]) {
      expect(FichaModeloSchema.safeParse(ficha).success).toBe(true);
    }
  });

  test('rechaza id de puerto inválido, duplicado y signo menos Unicode', () => {
    const base = FICHA_TRACER4210AN;
    expect(FichaModeloSchema.safeParse({ ...base, puertos: [{ ...base.puertos[0], id: 'PV+' }] }).success).toBe(false);
    expect(FichaModeloSchema.safeParse({ ...base, puertos: [base.puertos[0], base.puertos[0]] }).success).toBe(false);
    expect(FichaModeloSchema.safeParse({ ...base, puertos: [{ ...base.puertos[0], polaridad: '−' }] }).success).toBe(false);
  });

  test('rechaza expresiones de código en condiciones', () => {
    const ficha = { ...FICHA_TRACER4210AN, estados: [{ si: 'eval(true)', entonces: {} }] };
    expect(FichaModeloSchema.safeParse(ficha).success).toBe(false);
  });

  test('sentido es opcional y rechaza valores fuera del enum', () => {
    const base = FICHA_TRACER4210AN;
    expect(FichaModeloSchema.safeParse(base).success).toBe(true);
    expect(FichaModeloSchema.safeParse({ ...base, puertos: [{ ...base.puertos[0], sentido: 'salida' }] }).success).toBe(true);
    expect(FichaModeloSchema.safeParse({ ...base, puertos: [{ ...base.puertos[0], sentido: 'retorno' }] }).success).toBe(false);
  });

  test('PoE y RF rechazan valores desconocidos sin perder magnitudes nuevas', () => {
    const base = FICHA_TRACER4210AN;
    const puerto = { ...base.puertos[0], tipo: 'poe-in', poe: ['pasivo-24', 'af'] };
    const rf = { protocolo: 'ePMP', modo: 'SM', frecuenciaMHz: [4900, 5900], antena: 'integrada' };
    const ficha = { ...base, puertos: [puerto], rf,
      estados: [{ si: { magnitud: 'poeEntradaV', op: '>', valor: 20 }, entonces: { pantalla: '{poeEntradaV} V' } }] };
    expect(FichaModeloSchema.safeParse(ficha).success).toBe(true);
    expect(FichaModeloSchema.safeParse({ ...ficha, puertos: [{ ...puerto, poe: 'desconocido' }] }).success).toBe(false);
    expect(FichaModeloSchema.safeParse({ ...ficha, rf: { ...rf, modo: 'repetidor' } }).success).toBe(false);
    expect(FichaModeloSchema.safeParse({ ...ficha, puertos: [{ ...puerto, poe: 'pasivo' }] }).success).toBe(false);
    expect(FichaModeloSchema.safeParse({ ...ficha, puertos: [{ ...puerto, tipo: 'poe-out', poe: ['af'] }] }).success).toBe(false);
    expect(FichaModeloSchema.safeParse({ ...ficha, puertos: [{ ...puerto, tipo: 'poe-out', poe: 'pasivo', poeDe: ['dc-p'] }] }).success).toBe(true);
  });

  test('ajustes validan defecto, ids únicos y puertos existentes', () => {
    const base = FICHA_TRACER4210AN;
    const perfil = { id: 'perfilBateria', nombre: 'Tipo de batería', defecto: 'sealed',
      opciones: [{ valor: 'sealed', etiqueta: 'Sealed', quimicas: ['AGM'] },
        { valor: 'lifepo4', etiqueta: 'LiFePO4', quimicas: ['LiFePO4'] }], puertos: ['bat-p'] };
    expect(FichaModeloSchema.safeParse({ ...base, ajustes: [perfil] }).success).toBe(true);
    expect(FichaModeloSchema.safeParse({ ...base, ajustes: [{ ...perfil, defecto: 'inexistente' }] }).success).toBe(false);
    expect(FichaModeloSchema.safeParse({ ...base, ajustes: [perfil, perfil] }).success).toBe(false);
    expect(FichaModeloSchema.safeParse({ ...base, ajustes: [{ ...perfil, puertos: ['inexistente'] }] }).success).toBe(false);
  });

  test('acepta radio PoE pasivo y router con SFP y alimentación DC', () => {
    const radio = {
      ...FICHA_TRACER4210AN, id: 'radio-prueba', modelo: 'Radio de prueba', vista: 'radio-cpe', rol: 'radio',
      puertos: [{ id: 'eth0', nombre: 'Ethernet PoE', tipo: 'poe-in', conector: { familia: 'RJ45' }, poe: 'pasivo-24' }],
      estados: [],
    };
    const router = {
      ...FICHA_TRACER4210AN, id: 'router-prueba', modelo: 'Router de prueba', vista: 'router', rol: 'router',
      puertos: [
        { id: 'eth0', nombre: 'Ethernet', tipo: 'datos', conector: { familia: 'RJ45' } },
        { id: 'sfp1', nombre: 'SFP', tipo: 'sfp', conector: { familia: 'SFP' }, pulido: 'UPC' },
        { id: 'dc-p', nombre: 'Alimentación', tipo: 'bateria', conector: { familia: 'DC-JACK' }, polaridad: '+' },
      ], estados: [],
    };
    expect(FichaModeloSchema.safeParse(radio).success).toBe(true);
    expect(FichaModeloSchema.safeParse(router).success).toBe(true);
    expect(FichaModeloSchema.safeParse({ ...radio, puertos: [{ ...radio.puertos[0], poe: 'desconocido' }] }).success).toBe(false);
    expect(FichaModeloSchema.safeParse({ ...router, puertos: [{ ...router.puertos[1], pulido: 'PC' }] }).success).toBe(false);
  });

  test('disposición exige cada puerto una vez y permite un jack compartido', () => {
    const base = FICHA_TRACER4210AN;
    const disposicion = { foto: 'energia/tracer.png', caras: [
      { id: 'abajo', puertos: base.puertos.map(p => p.id) },
    ], leds: { posicion: 'columna-izq' }, colorCarcasa: '#F2F4F6' };
    const con = (d: unknown) => ({ ...base, frente: { ...base.frente, disposicion: d } });
    const valida = (d: unknown) => FichaModeloSchema.safeParse(con(d)).success;
    expect(FichaModeloSchema.safeParse(con(disposicion)).success).toBe(true);
    expect(valida({ ...disposicion, caras: [{ id: 'abajo', puertos: ['pv-p|pv-n', ...base.puertos.slice(2).map(p => p.id)] }] })).toBe(true);
    expect(valida({ ...disposicion, caras: [{ id: 'abajo', puertos: ['inexistente', ...base.puertos.map(p => p.id)] }] })).toBe(false);
    expect(valida({ ...disposicion, caras: [{ id: 'abajo', puertos: [...base.puertos.map(p => p.id), 'pv-p'] }] })).toBe(false);
    expect(valida({ ...disposicion, caras: [{ id: 'abajo', puertos: base.puertos.slice(1).map(p => p.id) }] })).toBe(false);
  });
});

describe('evaluarEstados', () => {
  test('Tracer: Voc 120 bloquea y Voc 90 no alarma', () => {
    expect(evaluarEstados(FICHA_TRACER4210AN, { conectados: new Set(), magnitudes: { vocEntrada: 120 } }).alarmas)
      .toEqual([{ nivel: 'BLOQUEO', mensaje: 'Sobrevoltaje FV: el arreglo supera 100 V Voc' }]);
    expect(evaluarEstados(FICHA_TRACER4210AN, { conectados: new Set(), magnitudes: { vocEntrada: 90 } }).alarmas).toEqual([]);
  });

  test('Tracer: batería conectada muestra voltaje con un decimal', () => {
    expect(evaluarEstados(FICHA_TRACER4210AN, { conectados: new Set(['bat-p']), magnitudes: { voltajeBateria: 12.8 } }).pantalla).toBe('12.8 V');
  });

  test('todas, alguna, no y precedencia de efectos', () => {
    const ficha = {
      ...FICHA_TRACER4210AN,
      estados: [
        { si: { todas: [{ conectado: 'bat-p' }, { magnitud: 'voltajeBateria', op: '>=', valor: 12 }] }, entonces: { led: { bat: 'verde' }, salida: { 'out-p': true }, pantalla: 'Batería' } },
        { si: { alguna: [{ magnitud: 'vocEntrada', op: '<', valor: 10 }, { no: { conectado: 'pv-p' } }] }, entonces: { led: { bat: 'rojo' }, salida: { 'out-p': false }, pantalla: '{voltajeBateria} V', alarma: { nivel: 'AVISO', mensaje: 'Sin panel' } } },
      ],
    };
    const resultado = evaluarEstados(FichaModeloSchema.parse(ficha), { conectados: new Set(['bat-p']), magnitudes: { voltajeBateria: 12.8 } });
    expect(resultado).toEqual({ leds: { bat: 'rojo' }, salidas: { 'out-p': false }, pantalla: '12.8 V', alarmas: [{ nivel: 'AVISO', mensaje: 'Sin panel' }] });
  });

  test('comparadores y magnitudes ausentes', () => {
    const ctx = { conectados: new Set<string>(), magnitudes: { vocEntrada: 100 } };
    expect(cumpleCondicion({ magnitud: 'vocEntrada', op: '<=', valor: 100 }, ctx)).toBe(true);
    expect(cumpleCondicion({ magnitud: 'vocEntrada', op: '>', valor: 100 }, ctx)).toBe(false);
    expect(cumpleCondicion({ magnitud: 'vocEntrada', op: '>=', valor: 100 }, ctx)).toBe(true);
    expect(cumpleCondicion({ magnitud: 'potenciaCarga', op: '<', valor: 100 }, ctx)).toBe(false);
  });
});
