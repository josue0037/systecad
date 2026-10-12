import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama } from './magnitudes';
import { resolverEnergia } from './energia';
import { validarDiagrama } from './motor';
import { estadoEquipos } from '../vista';
import { BATERIA_SOLAR, cadenaSolar, SLUGS_CADENA_SOLAR } from '../__fixtures__/cadena-solar';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ids = [
  ...SLUGS_CADENA_SOLAR, 'linea-cfe', 'inversor-contactos-12v-300w', 'regleta-6-tomas',
  'eliminador-hex-s-24v-1-2a', 'mikrotik-hex-s-rb760igs',
  'inversor-ipower-280w-ip35011',
];
const fichas = ids.map(id => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${id}.json`), 'utf8'))));
const e = (id: string, modeloId: string, ajustes?: Record<string, string>): DispositivoDiagrama => ({ id, modeloId, ajustes });
const c = (id: string, desde: string, puertoDesde: string, hacia: string, puertoHacia: string): ConexionDiagrama =>
  ({ id, desde, puertoDesde, hacia, puertoHacia });

const solar = cadenaSolar();
const sitioSolar = () => {
  const equipos = [...solar.equipos, e('inv', 'inversor-contactos-12v-300w'),
    e('fuente', 'eliminador-hex-s-24v-1-2a'), e('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [...solar.cables, c('1', BATERIA_SOLAR, 't-p', 'inv', 'dc-p'), c('2', BATERIA_SOLAR, 't-n', 'inv', 'dc-n'),
    c('3', 'inv', 'ac-out-1', 'fuente', 'ac-in'), c('4', 'fuente', 'dc-p', 'hex', 'dc-p'), c('5', 'fuente', 'dc-n', 'hex', 'dc-n')];
  return { equipos, cables };
};

test('sistema solar → inversor con contactos → eliminador → hEX S encendido', () => {
  const { equipos, cables } = sitioSolar();

  const magnitudes = calcularMagnitudes(fichas, equipos, cables);
  const resultados = validarDiagrama(fichas, equipos, cables, {});

  expect(magnitudes.get('fuente')?.voltajeCA).toBe(120);
  expect(magnitudes.get('hex')?.voltajeEntrada).toBe(24);
  expect([...resultados.values()].every(r => r.nivel !== 'BLOQUEO')).toBe(true);
});

test('los contactos del inversor entregan CA que viene del inversor', () => {
  const { equipos, cables } = sitioSolar();

  const energia = resolverEnergia(fichas, equipos, cables);

  expect(energia.senalSalida('inv', 'ac-out-2')).toEqual({ tipo: 'CA', voltaje: 120, origen: 'inversor' });
});

test('sin panel que recargue la batería, el inversor no entrega CA', () => {
  const { equipos, cables } = sitioSolar();
  const sinPanel = cables.filter(x => !x.id.startsWith('sol-panel'));

  const magnitudes = calcularMagnitudes(fichas, equipos, sinPanel);

  expect(magnitudes.get('fuente')?.voltajeCA).toBeUndefined();
  expect(magnitudes.get('hex')?.voltajeEntrada).toBeUndefined();
});

test('sin el polo negativo el inversor no entrega CA', () => {
  const { equipos, cables } = sitioSolar();

  const energia = resolverEnergia(fichas, equipos, cables.filter(x => x.id !== '2'));

  expect(energia.voltajeSalida('inv', 'ac-out-1')).toBeUndefined();
});

test('la regleta acepta los 110 V de un inversor y alimenta un eliminador universal', () => {
  const equipos = [...solar.equipos, e('inv', 'inversor-ipower-280w-ip35011'),
    e('toma', 'regleta-6-tomas'), e('fuente', 'eliminador-hex-s-24v-1-2a'), e('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [...solar.cables, c('1', BATERIA_SOLAR, 't-p', 'inv', 'dc-p'), c('2', BATERIA_SOLAR, 't-n', 'inv', 'dc-n'),
    c('3', 'inv', 'ac', 'toma', 'ac-in'), c('4', 'toma', 'ac-out-1', 'fuente', 'ac-in'),
    c('5', 'fuente', 'dc-p', 'hex', 'dc-p'), c('6', 'fuente', 'dc-n', 'hex', 'dc-n')];

  const magnitudes = calcularMagnitudes(fichas, equipos, cables);

  expect(magnitudes.get('toma')?.voltajeCA).toBe(110);
  expect(magnitudes.get('hex')?.voltajeEntrada).toBe(24);
});

test('la regleta de 127 V sigue sin aceptar una línea CFE de 220 V', () => {
  const equipos = [e('red', 'linea-cfe', { voltaje: '220' }), e('toma', 'regleta-6-tomas')];
  const cables = [c('1', 'red', 'ac-out-1', 'toma', 'ac-in')];

  const magnitudes = calcularMagnitudes(fichas, equipos, cables);

  expect(magnitudes.get('toma')?.voltajeCA).toBeUndefined();
});

test('el inversor con contactos rotula lo que entrega; sin batería dice que no hay energía', () => {
  const { equipos, cables } = sitioSolar();

  const conEnergia = estadoEquipos(fichas, equipos, cables).get('inv')?.pantalla;
  const sinEnergia = estadoEquipos(fichas, equipos, []).get('inv')?.pantalla;

  expect(conEnergia).toBe('120 V CA · inversor');
  expect(sinEnergia).toBeUndefined();
});
