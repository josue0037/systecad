import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama } from './magnitudes';
import { resolverEnergia } from './energia';
import { estadoEquipos } from '../vista';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ids = [
  'panel-longi-hi-mo-x10-540w', 'mppt-40a-voc100-xtra4210n', 'bateria-agm-12v-100ah-pl100d12v2',
  'linea-cd-bateria-solar', 'convertidor-cd-12-24', 'cargador-npb-240-12tb-13-5a', 'linea-cfe',
  'inversor-contactos-12v-300w',
];
const fichas = ids.map(id => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${id}.json`), 'utf8'))));
const e = (id: string, modeloId: string): DispositivoDiagrama => ({ id, modeloId });
const c = (desde: string, puertoDesde: string, hacia: string, puertoHacia: string): ConexionDiagrama =>
  ({ id: `${desde}.${puertoDesde}>${hacia}.${puertoHacia}`, desde, puertoDesde, hacia, puertoHacia });
const par = (desde: string, a: string, hacia: string, b: string) =>
  [c(desde, `${a}-p`, hacia, `${b}-p`), c(desde, `${a}-n`, hacia, `${b}-n`)];

const equipos = [e('panel', 'panel-longi-hi-mo-x10-540w'), e('mppt', 'mppt-40a-voc100-xtra4210n'),
  e('bat', 'bateria-agm-12v-100ah-pl100d12v2'), e('linea', 'linea-cd-bateria-solar'), e('conv', 'convertidor-cd-12-24')];
const panelAControlador = par('panel', 'pv', 'mppt', 'pv');
const controladorABateria = par('mppt', 'bat', 'bat', 't');
const cargaAConvertidor = par('mppt', 'out', 'conv', 'in');

describe('la energía solar solo existe con la cadena completa', () => {
  test('panel → controlador → batería → LOAD → convertidor: hay energía y el origen es solar', () => {
    const cables = [...panelAControlador, ...controladorABateria, ...cargaAConvertidor];

    const magnitudes = calcularMagnitudes(fichas, equipos, cables);
    const energia = resolverEnergia(fichas, equipos, cables);

    expect(magnitudes.get('conv')?.voltajeEntrada).toBe(12);
    expect(energia.senalSalida('mppt', 'out-p')).toEqual({ tipo: 'CD', voltaje: 12, origen: 'solar' });
  });

  test('sin panel la batería no se recarga: el controlador corta LOAD y el convertidor queda sin energía', () => {
    const cables = [...controladorABateria, ...cargaAConvertidor];

    const magnitudes = calcularMagnitudes(fichas, equipos, cables);

    expect(magnitudes.get('conv')?.voltajeEntrada).toBeUndefined();
  });

  test('con un solo polo del panel conectado tampoco hay recarga', () => {
    const cables = [panelAControlador[0], ...controladorABateria, ...cargaAConvertidor];

    const magnitudes = calcularMagnitudes(fichas, equipos, cables);

    expect(magnitudes.get('conv')?.voltajeEntrada).toBeUndefined();
  });

  test('una batería suelta conectada directo a un equipo no lo alimenta', () => {
    const cables = par('bat', 't', 'inv', 'dc');

    const energia = resolverEnergia(fichas, [...equipos, e('inv', 'inversor-contactos-12v-300w')], cables);

    expect(energia.voltajeSalida('inv', 'ac-out-1')).toBeUndefined();
  });

  test('la batería avisa que le falta fuente de carga', () => {
    const cables = [...controladorABateria, ...cargaAConvertidor];

    const alarmas = estadoEquipos(fichas, equipos, cables).get('bat')?.alarmas.map(a => a.mensaje) ?? [];

    expect(alarmas.some(m => m.includes('fuente de carga'))).toBe(true);
  });

  test('con la cadena completa la batería no muestra ese aviso', () => {
    const cables = [...panelAControlador, ...controladorABateria, ...cargaAConvertidor];

    const alarmas = estadoEquipos(fichas, equipos, cables).get('bat')?.alarmas.map(a => a.mensaje) ?? [];

    expect(alarmas.some(m => m.includes('fuente de carga'))).toBe(false);
  });
});

describe('la línea CD reparte energía, no la crea', () => {
  test('sola no entrega nada', () => {
    const energia = resolverEnergia(fichas, equipos, par('linea', 'out-1', 'conv', 'in'));

    expect(energia.voltajeSalida('linea', 'out-1-p')).toBeUndefined();
  });

  test('alimentada desde la batería de un sistema solar completo reparte 12 V de origen solar', () => {
    const cables = [...panelAControlador, ...controladorABateria, ...par('bat', 't', 'linea', 'in'), ...par('linea', 'out-1', 'conv', 'in')];

    const energia = resolverEnergia(fichas, equipos, cables);
    const magnitudes = calcularMagnitudes(fichas, equipos, cables);

    expect(energia.senalSalida('linea', 'out-1-p')).toEqual({ tipo: 'CD', voltaje: 12, origen: 'solar' });
    expect(magnitudes.get('conv')?.voltajeEntrada).toBe(12);
  });

  test('la ficha ya no trae ajustes de voltaje ni de origen: los da la fuente real', () => {
    const linea = fichas.find(f => f.id === 'linea-cd-bateria-solar')!;

    expect(linea.ajustes ?? []).toEqual([]);
    expect(linea.puertos.filter(p => p.sentido === 'entrada').map(p => p.id)).toEqual(['in-p', 'in-n']);
  });
});

describe('una batería también se sostiene con cargador y red', () => {
  const conRed = [e('red', 'linea-cfe'), e('cargador', 'cargador-npb-240-12tb-13-5a'),
    e('bat', 'bateria-agm-12v-100ah-pl100d12v2'), e('linea', 'linea-cd-bateria-solar'), e('conv', 'convertidor-cd-12-24')];
  const salida = [...par('cargador', 'out', 'bat', 't'), ...par('bat', 't', 'linea', 'in'), ...par('linea', 'out-1', 'conv', 'in')];

  test('CFE → cargador → batería → línea CD con energía, origen batería', () => {
    const cables = [c('red', 'ac-out-1', 'cargador', 'ac'), ...salida];

    const energia = resolverEnergia(fichas, conRed, cables);

    expect(energia.senalSalida('linea', 'out-1-p')).toEqual({ tipo: 'CD', voltaje: 12, origen: 'bateria' });
  });

  test('con el cargador desenchufado la batería no se sostiene', () => {
    const energia = resolverEnergia(fichas, conRed, salida);

    expect(energia.voltajeSalida('linea', 'out-1-p')).toBeUndefined();
  });
});
