// Estados de campo (puertos, bornes, cables y equipo): node --test functions-pruebas/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import {
  cableActivo, clavePuerto, conexionesActivas, marcaDePuerto, marcaValida, mensajeBloqueo, motivosPuerto, nuevaMarca,
  puertosNoDisponibles, situacionCable, textoMarca, unidadCable, unidadPuerto,
} from '../src/topology-app/utils/estados.ts';

const jack = (id: string, polaridad: '+' | '-') => ({ id, nombre: `DC ${polaridad}`, tipo: 'carga-cd', sentido: 'entrada', polaridad, conector: { familia: 'DC-JACK' } });
const rj45 = (id: string) => ({ id, nombre: id, tipo: 'datos', sentido: 'bidireccional', conector: { familia: 'RJ45' } });
const hex = { id: 'hex', modelo: 'hEX S', puertos: [jack('dc-p', '+'), jack('dc-n', '-'), rj45('eth1'), rj45('eth2')] } as never;
const fichas = { hex } as never;
const marca = { estado: 'no-funciona' as const, motivo: 'Sin enlace', fecha: '2026-10-27T12:00:00.000Z', autor: 'Josue' };
const equipo = (id: string, extra = {}) => ({ id, modelId: 'hex', status: 'operativo' as const, config: [], photos: [], x: 0, y: 0, ...extra });
const cable = (id: string, puerto: string, extra = {}) =>
  ({ id, cableTypeId: 'utp', sourceDeviceId: 'A', sourcePort: puerto, targetDeviceId: 'B', targetPort: 'eth1', ...extra });

test('una marca guardada se revisa: lo que no encaja se descarta', () => {
  assert.equal(marcaValida(marca), true);
  assert.equal(marcaValida({ ...marca, medicion: { valor: -23.5, unidad: 'dBm' } }), true);
  assert.equal(marcaValida({ ...marca, estado: 'roto' }), false);
  assert.equal(marcaValida({ estado: 'deshabilitado' }), false, 'sin fecha');
  assert.equal(marcaValida({ ...marca, medicion: { valor: 'x', unidad: 'V' } }), false);
  assert.equal(marcaValida({ ...marca, medicion: { valor: 12, unidad: 'A' } }), false);
  assert.equal(marcaValida('No funciona'), false);
});

test('en un jack los dos polos comparten una sola marca', () => {
  assert.equal(clavePuerto(hex, 'dc-n'), 'dc-p');
  assert.equal(clavePuerto(hex, 'eth2'), 'eth2');
  assert.equal(clavePuerto(undefined, 'lan'), 'lan', 'equipo sin ficha: el nombre del puerto es la clave');
  const d = equipo('A', { puertosEstado: { 'dc-p': marca } });
  assert.equal(marcaDePuerto(d, hex, 'dc-n'), marca);
  assert.deepEqual([...puertosNoDisponibles({ A: d } as never, fichas)].sort(), ['A:dc-n', 'A:dc-p']);
});

test('cable marcado o de un equipo retirado: sigue dibujado, pero el análisis lo trata como desconectado', () => {
  const devices = { A: equipo('A'), B: equipo('B') } as never;
  assert.equal(cableActivo(cable('c1', 'eth2'), devices), true);
  assert.equal(cableActivo(cable('c1', 'eth2', { estado: marca }), devices), false);
  assert.equal(cableActivo(cable('c1', 'eth2'), { A: equipo('A', { status: 'retirado' }), B: equipo('B') } as never), false);
  // el equipo en falla sigue conectado: su estado lo decide el técnico y no quita cables
  assert.equal(cableActivo(cable('c1', 'eth2'), { A: equipo('A', { status: 'falla' }), B: equipo('B') } as never), true);
  const activas = conexionesActivas({ c1: cable('c1', 'eth2'), c2: cable('c2', 'eth1', { estado: { ...marca, estado: 'deshabilitado' } }) } as never, devices);
  assert.deepEqual(activas.map(c => c.id), ['c1']);
});

test('un cable sano en un puerto que no funciona se señala aparte', () => {
  const devices = { A: equipo('A', { puertosEstado: { eth2: marca } }), B: equipo('B') } as never;
  assert.equal(situacionCable(cable('c1', 'eth2') as never, devices, fichas), 'puerto-roto');
  assert.equal(situacionCable(cable('c1', 'eth2', { estado: marca }) as never, devices, fichas), 'no-funciona');
  // un puerto deshabilitado no es una falla del cable
  const deshabilitado = { A: equipo('A', { puertosEstado: { eth2: { ...marca, estado: 'deshabilitado' } } }), B: equipo('B') } as never;
  assert.equal(situacionCable(cable('c1', 'eth2') as never, deshabilitado, fichas), undefined);
});

test('motivos y medición según el conector', () => {
  assert.ok(motivosPuerto(rj45('eth1') as never).includes('Sin enlace'));
  assert.ok(motivosPuerto(jack('dc-p', '+') as never).includes('Sulfatado u oxidado'));
  assert.ok(motivosPuerto({ tipo: 'fibra', conector: { familia: 'SC' } } as never).includes('Conector sucio'));
  assert.equal(unidadPuerto(rj45('eth1') as never), undefined);
  assert.equal(unidadPuerto(jack('dc-p', '+') as never), 'V');
  assert.equal(unidadPuerto({ tipo: 'sfp', conector: { familia: 'SFP' } } as never), 'dBm');
  assert.equal(unidadCable(jack('a', '+') as never, { ...jack('b', '+'), tipo: 'bateria' } as never), 'V');
});

test('el aviso de bloqueo dice qué tiene el puerto y cómo liberarlo', () => {
  const texto = mensajeBloqueo(marca, 'eth2');
  assert.match(texto, /eth2 está marcado como No funciona \(sin enlace, .*Josue\)/);
  assert.match(texto, /Quita la marca si ya se reparó/);
  assert.match(textoMarca({ ...marca, medicion: { valor: 0.4, unidad: 'V' } }), /^No funciona · Sin enlace · 0.4 V · /);
});

test('cambiar de No funciona a Deshabilitado conserva motivo y nota, con fecha y autor nuevos', () => {
  const cambio = nuevaMarca('deshabilitado', { ...marca, nota: 'LED apagado' }, 'Ana', new Date('2026-10-28T09:00:00Z'));
  assert.deepEqual(cambio, { estado: 'deshabilitado', motivo: 'Sin enlace', nota: 'LED apagado', fecha: '2026-10-28T09:00:00.000Z', autor: 'Ana' });
});
