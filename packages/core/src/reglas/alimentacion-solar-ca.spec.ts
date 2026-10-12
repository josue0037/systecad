import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama } from './magnitudes';
import { resolverEnergia } from './energia';
import { validarDiagrama } from './motor';
import { estadoEquipos } from '../vista';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ids = [
  'linea-cd-bateria-solar', 'linea-cfe', 'inversor-contactos-12v-300w', 'regleta-6-tomas',
  'eliminador-hex-s-24v-1-2a', 'mikrotik-hex-s-rb760igs',
  'inversor-ipower-280w-ip35011', 'bateria-agm-12v-100ah-pl100d12v2',
];
const fichas = ids.map(id => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${id}.json`), 'utf8'))));
const e = (id: string, modeloId: string, ajustes?: Record<string, string>): DispositivoDiagrama => ({ id, modeloId, ajustes });
const c = (id: string, desde: string, puertoDesde: string, hacia: string, puertoHacia: string): ConexionDiagrama =>
  ({ id, desde, puertoDesde, hacia, puertoHacia });

const sitioSolar = (voltaje: '12' | '24') => {
  const equipos = [e('solar', 'linea-cd-bateria-solar', { origen: 'solar', voltaje }),
    e('inv', 'inversor-contactos-12v-300w'), e('fuente', 'eliminador-hex-s-24v-1-2a'), e('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [c('1', 'solar', 'out-1-p', 'inv', 'dc-p'), c('2', 'solar', 'out-1-n', 'inv', 'dc-n'),
    c('3', 'inv', 'ac-out-1', 'fuente', 'ac-in'), c('4', 'fuente', 'dc-p', 'hex', 'dc-p'), c('5', 'fuente', 'dc-n', 'hex', 'dc-n')];
  return { equipos, cables };
};

test('línea solar 12 V → inversor con contactos → eliminador → hEX S encendido', () => {
  const { equipos, cables } = sitioSolar('12');

  const magnitudes = calcularMagnitudes(fichas, equipos, cables);
  const resultados = validarDiagrama(fichas, equipos, cables, {});

  expect(magnitudes.get('fuente')?.voltajeCA).toBe(120);
  expect(magnitudes.get('hex')?.voltajeEntrada).toBe(24);
  expect([...resultados.values()].every(r => r.nivel !== 'BLOQUEO')).toBe(true);
});

test('los contactos del inversor entregan CA que viene del inversor', () => {
  const { equipos, cables } = sitioSolar('12');

  const energia = resolverEnergia(fichas, equipos, cables);

  expect(energia.senalSalida('inv', 'ac-out-2')).toEqual({ tipo: 'CA', voltaje: 120, origen: 'inversor' });
});

test('un inversor de 12 V no arranca en una línea de 24 V', () => {
  const { equipos, cables } = sitioSolar('24');

  const magnitudes = calcularMagnitudes(fichas, equipos, cables);

  expect(magnitudes.get('fuente')?.voltajeCA).toBeUndefined();
  expect(magnitudes.get('hex')?.voltajeEntrada).toBeUndefined();
});

test('sin el polo negativo el inversor no entrega CA', () => {
  const { equipos, cables } = sitioSolar('12');

  const energia = resolverEnergia(fichas, equipos, cables.filter(x => x.id !== '2'));

  expect(energia.voltajeSalida('inv', 'ac-out-1')).toBeUndefined();
});

test('la regleta acepta los 110 V de un inversor y alimenta un eliminador universal', () => {
  const equipos = [e('bat', 'bateria-agm-12v-100ah-pl100d12v2'), e('inv', 'inversor-ipower-280w-ip35011'),
    e('toma', 'regleta-6-tomas'), e('fuente', 'eliminador-hex-s-24v-1-2a'), e('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [c('1', 'bat', 't-p', 'inv', 'dc-p'), c('2', 'bat', 't-n', 'inv', 'dc-n'),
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
  const { equipos, cables } = sitioSolar('12');

  const conEnergia = estadoEquipos(fichas, equipos, cables).get('inv')?.pantalla;
  const sinEnergia = estadoEquipos(fichas, equipos, []).get('inv')?.pantalla;

  expect(conEnergia).toBe('120 V CA · inversor');
  expect(sinEnergia).toBeUndefined();
});
