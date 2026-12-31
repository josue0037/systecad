// Descarga de nodos compartidos al dispositivo: node --test functions-pruebas/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { textoDescarga } from '../src/beta/descarga.ts';
import { fotosDeNodo } from '../src/plataforma/fotosComun.ts';

const nodos = [{ id: 'a', version: 3 }, { id: 'b', version: 1 }];

test('durante la descarga dice cuál va', () => {
  assert.equal(textoDescarga(nodos, { versiones: {}, fecha: null }, { hechos: 1, total: 2, fotos: 4, fallidas: 0, sinRed: false }), 'Descargando 2 de 2… 4 fotos.');
});

test('cuenta solo los nodos con la versión vigente', () => {
  const t = textoDescarga(nodos, { versiones: { a: 2, b: 1 }, fecha: null }, null);
  assert.equal(t, '1 de 2 en este dispositivo.');
});

test('todo guardado, con fecha', () => {
  const t = textoDescarga(nodos, { versiones: { a: 3, b: 1 }, fecha: '2026-12-31T18:00:00Z' }, null);
  assert.match(t, /^Los 2 nodos están en este dispositivo · última descarga /);
});

test('sin señal o con fotos fallidas invita a reintentar', () => {
  assert.match(textoDescarga(nodos, { versiones: {}, fecha: null }, { hechos: 1, total: 2, fotos: 0, fallidas: 0, sinRed: true }), /Se cortó la señal/);
  assert.match(textoDescarga(nodos, { versiones: { a: 3, b: 1 }, fecha: null }, { hechos: 2, total: 2, fotos: 3, fallidas: 1, sinRed: false }), /1 foto no se pudo bajar/);
});

test('saca las fotos de un nodo sin repetir', () => {
  const datos = JSON.stringify({ devices: { d1: { photos: [{ id: 'f', uri: '/api/topologia/foto?id=abc-123' }, { id: 'g', uri: '/api/topologia/foto?id=abc-123' }] }, d2: { photo: '/api/topologia/foto?id=zz9' } } });
  assert.deepEqual(fotosDeNodo(datos), ['/api/topologia/foto?id=abc-123', '/api/topologia/foto?id=zz9']);
  assert.deepEqual(fotosDeNodo('{}'), []);
});
