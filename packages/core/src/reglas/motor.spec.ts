import { CATALOGO_PILOTO, CONNECTIONS_ERR, CONNECTIONS_OK, DEVICES } from '../__fixtures__/catalogo-piloto';
import { FICHA_TRACER4210AN } from '../__fixtures__/ficha-tracer4210an';
import type { ContextoPuerto, Nivel } from './tipos';
import {
  reglaBancoMppt, reglaCableInversor, reglaConector, reglaMismoEquipo,
  reglaPolaridad, reglaQuimicaBanco, reglaQuimicaCarga, reglaVoltaje,
  validarConexion, validarDiagrama,
} from './motor';

const ctx = (modeloId: string, puertoId: string): ContextoPuerto => {
  const modelo = CATALOGO_PILOTO.find(item => item.id === modeloId)!;
  return { modelo, puerto: modelo.puertos.find(item => item.id === puertoId)! };
};

describe('15 casos del piloto', () => {
  const casos: [string, string, string, string, string, Nivel][] = [
    ['panel PV+ -> MPPT PV+', 'm-panel', 'pv-p', 'm-mppt', 'pv-p', 'OK'],
    ['panel PV+ -> MPPT PV- (género)', 'm-panel', 'pv-p', 'm-mppt', 'pv-n', 'BLOQUEO'],
    ['panel PV+ -> MPPT PV+ rev', 'm-panel', 'pv-p', 'm-mppt', 'pv-p', 'OK'],
    ['AGM T+ -> LiFePO4 T+', 'm-agm', 't-p', 'm-lfp', 't-p', 'BLOQUEO'],
    ['LFP T+ -> AGM T+', 'm-lfp', 't-p', 'm-agm', 't-p', 'BLOQUEO'],
    ['AGM T+ -> MPPT BAT-', 'm-agm', 't-p', 'm-mppt', 'bat-n', 'BLOQUEO'],
    ['MPPT BAT+ -> AGM T+', 'm-mppt', 'bat-p', 'm-agm', 't-p', 'AVISO'],
    ['AGM T+ -> INV DC+', 'm-agm', 't-p', 'm-inv', 'dc-p', 'AVISO'],
    ['AGM T+ -> INV DC-', 'm-agm', 't-p', 'm-inv', 'dc-n', 'BLOQUEO'],
    ['INV DC+ -> router AC', 'm-inv', 'dc-p', 'm-router', 'ac', 'BLOQUEO'],
    ['INV AC -> router AC', 'm-inv', 'ac', 'm-router', 'ac', 'OK'],
    ['CARG OUT+ -> AGM T+', 'm-carg', 'out-p', 'm-agm', 't-p', 'OK'],
    ['panel PV- -> MPPT PV-', 'm-panel', 'pv-n', 'm-mppt', 'pv-n', 'OK'],
    ['panel PV- -> MPPT PV+ (género H-H)', 'm-panel', 'pv-n', 'm-mppt', 'pv-p', 'BLOQUEO'],
    ['mismo equipo panel', 'm-panel', 'pv-p', 'm-panel', 'pv-n', 'BLOQUEO'],
  ];

  test.each(casos)('%s', (_nombre, modeloA, puertoA, modeloB, puertoB, nivel) => {
    const resultado = validarConexion(ctx(modeloA, puertoA), ctx(modeloB, puertoB));
    expect(resultado.nivel).toBe(nivel);
    expect(resultado.hallazgos).toHaveLength(nivel === 'OK' ? 0 : 1);
  });
});

describe('plano y reglas', () => {
  test('conexiones correctas y banco mixto', () => {
    const correctas = validarDiagrama(CATALOGO_PILOTO, DEVICES, CONNECTIONS_OK);
    expect(correctas.size).toBe(7);
    expect([...correctas.values()].map(item => item.nivel)).toEqual(['OK', 'OK', 'AVISO', 'AVISO', 'AVISO', 'AVISO', 'OK']);
    const erroneas = validarDiagrama(CATALOGO_PILOTO, DEVICES, CONNECTIONS_ERR);
    expect([...erroneas.values()].map(item => item.hallazgos[0].codigo)).toEqual(['QUIMICA_BANCO', 'QUIMICA_BANCO']);
  });

  test.each([
    ['SIN_EQUIPO', 'sin-equipo', 'd-agm', 't-p'],
    ['SIN_MODELO', 'd-falso', 'd-agm', 't-p'],
    ['SIN_PUERTO', 'd-panel', 'd-agm', 'inexistente'],
  ])('%s uniforme', (codigo, desde, hacia, puertoDesde) => {
    const dispositivos = [...DEVICES, { id: 'd-falso', modeloId: 'm-falso' }];
    const resultado = validarDiagrama(CATALOGO_PILOTO, dispositivos, [{ id: 'x', desde, puertoDesde, hacia, puertoHacia: 't-p' }]).get('x')!;
    expect(resultado).toMatchObject({ nivel: 'BLOQUEO', hallazgos: [{ codigo }] });
    if (codigo === 'SIN_PUERTO') expect(resultado.hallazgos[0].mensaje).toContain('equipo');
  });

  test('dos dispositivos del mismo modelo no son el mismo equipo', () => {
    const dispositivos = [{ id: 'a', modeloId: 'm-agm' }, { id: 'b', modeloId: 'm-agm' }];
    const resultado = validarDiagrama(CATALOGO_PILOTO, dispositivos, [{ id: 'x', desde: 'a', puertoDesde: 't-p', hacia: 'b', puertoHacia: 't-p' }]).get('x')!;
    expect(resultado.hallazgos.map(item => item.codigo)).not.toContain('MISMO_EQUIPO');
  });

  test('la corriente del inversor usa potencia y voltaje del modelo', () => {
    const aviso = reglaCableInversor(ctx('m-agm', 't-p'), ctx('m-inv', 'dc-p'))!;
    expect(aviso.mensaje).toContain('41.7 A');
    expect(aviso.sugerencia).toContain('60 A');
    const cambiado = ctx('m-inv', 'dc-p');
    cambiado.modelo = { ...cambiado.modelo, potenciaW: 600 };
    expect(reglaCableInversor(ctx('m-agm', 't-p'), cambiado)?.mensaje).toContain('55.6 A');
    expect(reglaCableInversor(ctx('m-agm', 't-p'), cambiado)?.sugerencia).toContain('80 A');
    // Inversor con rango de entrada (10.5–16.5 V): se calcula con el mínimo, que es el peor caso.
    const rango = ctx('m-inv', 'dc-p');
    rango.modelo = { ...rango.modelo, potenciaW: 300 };
    rango.puerto = { ...rango.puerto, v: [10.5, 16.5] };
    expect(reglaCableInversor(ctx('m-agm', 't-p'), rango)?.mensaje).toBe('Entrada de inversor 300 W @ 10.5 V → ~31.7 A con eficiencia del 90 %.');
    expect(reglaCableInversor(ctx('m-agm', 't-p'), rango)?.sugerencia).toContain('40 A');
  });

  test('precedencia y casos individuales de las reglas', () => {
    expect(reglaMismoEquipo(ctx('m-panel', 'pv-p'), ctx('m-panel', 'pv-n'))?.codigo).toBe('MISMO_EQUIPO');
    expect(reglaQuimicaBanco(ctx('m-agm', 't-p'), ctx('m-lfp', 't-p'))?.codigo).toBe('QUIMICA_BANCO');
    expect(reglaConector(ctx('m-inv', 'dc-p'), ctx('m-router', 'ac'))?.codigo).toBe('CONECTOR');
    expect(reglaConector(ctx('m-panel', 'pv-p'), ctx('m-mppt', 'pv-n'))?.codigo).toBe('MC4_GENERO');
    // Entre bornes de batería cada cable lleva su zapata: T4 con M8 no es incompatible.
    expect(reglaConector(ctx('m-agm', 't-p'), ctx('m-lfp', 't-p'))).toBeNull();
    expect(reglaPolaridad(ctx('m-agm', 't-p'), ctx('m-inv', 'dc-n'))?.codigo).toBe('POLARIDAD');
    expect(reglaBancoMppt(ctx('m-mppt', 'bat-p'), ctx('m-agm', 't-p'))?.codigo).toBe('BANCO_MPPT');
    expect(reglaConector(ctx('m-carg', 'ac'), ctx('m-router', 'ac'))).toBeNull();
  });

  test('voltaje incompatible y química de carga no admitida', () => {
    const alto = ctx('m-agm', 't-p');
    alto.puerto = { ...alto.puerto, v: 24 };
    expect(reglaVoltaje(alto, ctx('m-inv', 'dc-p'))?.codigo).toBe('VOLTAJE');
    const cargador = ctx('m-carg', 'out-p');
    cargador.puerto = { ...cargador.puerto, quimicas: ['AGM'] };
    expect(reglaQuimicaCarga(cargador, ctx('m-lfp', 't-p'))?.codigo).toBe('QUIMICA_CARGA');
  });

  test('RTS sin polaridad frente a borne positivo da un diagnóstico claro', () => {
    const temp = { modelo: FICHA_TRACER4210AN, puerto: FICHA_TRACER4210AN.puertos.find(item => item.id === 'temp')! };
    const bateria = ctx('m-agm', 't-p');
    expect(reglaPolaridad(temp, bateria)?.codigo).toBe('POLARIDAD_INDEFINIDA');
    expect(validarConexion(temp, bateria)).toMatchObject({
      nivel: 'BLOQUEO',
      hallazgos: [{ codigo: 'POLARIDAD_INDEFINIDA', mensaje: expect.stringContaining('RTS no tiene polaridad') }],
    });
  });

  test('avisa al mezclar modelos de batería en paralelo con bornes compatibles', () => {
    const primera = { ...ctx('m-agm', 't-p'), equipoId: 'bateria-1' };
    const segunda = { ...ctx('m-agm', 't-p'), equipoId: 'bateria-2',
      modelo: { ...ctx('m-agm', 't-p').modelo, id: 'otro-modelo' } };
    expect(validarConexion(primera, segunda)).toMatchObject({
      nivel: 'AVISO', hallazgos: [{ codigo: 'MEZCLA_BANCO' }],
    });
  });

  test('paneles de distinto modelo en serie avisan sin bloquear por polaridad', () => {
    const primero = { ...ctx('m-panel', 'pv-p'), equipoId: 'panel-1' };
    const segundo = { ...ctx('m-panel', 'pv-n'), equipoId: 'panel-2',
      modelo: { ...ctx('m-panel', 'pv-n').modelo, id: 'otro-panel' } };
    expect(validarConexion(primero, segundo)).toMatchObject({
      nivel: 'AVISO', hallazgos: [{ codigo: 'SERIE_MEZCLA' }],
    });
  });
});
