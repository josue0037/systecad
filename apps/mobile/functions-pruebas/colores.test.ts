// Color de los cables: node --test functions-pruebas/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { COLORES_CABLE } from '@compuzells/core';
import { avisoPolaridad, colorDeCable, esHex, nombreColor, normalizarHex } from '../src/topology-app/utils/colorCable.ts';

const borne = (polaridad: '+' | '-') => ({ id: polaridad === '+' ? 'bat-p' : 'bat-n', nombre: 'BAT', tipo: 'bateria', conector: { familia: 'TERMINAL' }, polaridad }) as never;
const rj45 = { id: 'eth1', nombre: 'eth1', tipo: 'datos', conector: { familia: 'RJ45' } } as never;

test('sin color a mano, el cable toma el color de su tipo', () => {
  assert.equal(colorDeCable({ color: '#EAB308' }, rj45, rj45), COLORES_CABLE.utp);
  assert.equal(colorDeCable({}, borne('+'), borne('+')), COLORES_CABLE.cdPositivo);
  assert.equal(colorDeCable({}, borne('-'), borne('-')), COLORES_CABLE.cdNegativo);
});

test('el color elegido a mano se respeta, y "Por defecto" lo regresa', () => {
  assert.equal(colorDeCable({ color: '#EAB308', colorManual: true }, rj45, rj45), '#EAB308');
  assert.equal(colorDeCable({ color: '#EAB308', colorManual: false }, rj45, rj45), COLORES_CABLE.utp);
  // un color a mano que no es código válido no se dibuja
  assert.equal(colorDeCable({ color: 'Amarillo', colorManual: true }, rj45, rj45), COLORES_CABLE.utp);
});

test('el código de "Otro" acepta #abc, abc123 y mayúsculas', () => {
  assert.equal(normalizarHex('#0af'), '#00AAFF');
  assert.equal(normalizarHex('00a3e0'), '#00A3E0');
  assert.equal(normalizarHex(' #00A3E0 '), '#00A3E0');
  assert.equal(normalizarHex('azul'), undefined);
  assert.equal(normalizarHex('#12345'), undefined);
  assert.ok(esHex('#00A3E0'));
  assert.ok(!esHex('Amarillo'));
});

test('avisa cuando el + va en negro o el − en rojo, sin bloquear', () => {
  assert.match(avisoPolaridad({ color: COLORES_CABLE.cdNegativo, colorManual: true }, borne('+'), borne('+')) ?? '', /\+ va en cable negro/);
  assert.match(avisoPolaridad({ color: '#dc2626', colorManual: true }, borne('-'), borne('-')) ?? '', /− va en cable rojo/);
  assert.equal(avisoPolaridad({ color: '#EAB308', colorManual: true }, borne('+'), borne('+')), undefined);
  assert.equal(avisoPolaridad({ color: COLORES_CABLE.cdNegativo }, borne('+'), borne('+')), undefined);
  assert.equal(avisoPolaridad({ color: COLORES_CABLE.cdNegativo, colorManual: true }, rj45, rj45), undefined);
});

test('el nombre de la muestra se muestra en la tarjeta', () => {
  assert.equal(nombreColor('#eab308'), 'Amarillo');
  assert.equal(nombreColor('#00a3e0'), '#00A3E0');
});
