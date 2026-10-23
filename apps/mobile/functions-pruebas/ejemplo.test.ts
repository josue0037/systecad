// Lienzo de ejemplo de la beta: node --test functions-pruebas/
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import { armarEscena, estadoTopologia, estructuraPorTipo, medidasEquipo, validarDiagrama, validarMontajes } from '@compuzells/core';
import { armarEjemplo } from '../src/beta/ejemplo.ts';

const catalogo = JSON.parse(readFileSync(new URL('../src/beta/catalogo-beta.json', import.meta.url), 'utf8'));
const { datos, cableTypes } = armarEjemplo(catalogo.fichas, [{ id: 'cable_utp', label: 'UTP' }]);

test('el ejemplo trae todos los equipos del catálogo', () => {
  const usados = new Set(Object.values(datos.devices).map(d => d.modelId));
  assert.deepEqual(Object.keys(catalogo.deviceModels).filter(m => !usados.has(m)), []);
});

test('todas las conexiones existen y ningún equipo queda sin cable', () => {
  const conectados = new Set(Object.values(datos.connections).flatMap(c => [c.sourceDeviceId, c.targetDeviceId]));
  assert.deepEqual(Object.keys(datos.devices).filter(id => !conectados.has(id)), []);
  for (const c of Object.values(datos.connections)) {
    for (const [equipo, puerto] of [[c.sourceDeviceId, c.sourcePort], [c.targetDeviceId, c.targetPort]]) {
      assert.ok(catalogo.fichas[datos.devices[equipo!].modelId].puertos.some((p: { id: string }) => p.id === puerto), `${equipo}.${puerto}`);
    }
    assert.ok(cableTypes.some(t => t.id === c.cableTypeId));
  }
});

test('sin bloqueos ni equipos apagados: solo quedan las recomendaciones de instalación', () => {
  const equipos = Object.values(datos.devices).map(d => ({ id: d.id, modeloId: d.modelId, ajustes: d.ajustes }));
  const cables = Object.values(datos.connections).map(c => ({ id: c.id, desde: c.sourceDeviceId, puertoDesde: c.sourcePort!, hacia: c.targetDeviceId, puertoHacia: c.targetPort! }));
  assert.deepEqual(estadoTopologia(Object.values(catalogo.fichas), equipos, cables), { estado: 'operativa', bloqueos: 0, apagados: [] });
  const resultados = validarDiagrama(Object.values(catalogo.fichas), equipos, cables, {});
  const codigos = new Set([...resultados.values()].flatMap(r => r.hallazgos.map(h => h.codigo)));
  assert.deepEqual([...codigos].sort(), ['BANCO_MPPT', 'CABLE_INVERSOR', 'CONECTOR_ADAPTADOR', 'EMPALME_PIGTAIL']);
});

test('se arma igual cada vez', () => {
  assert.deepEqual(armarEjemplo(catalogo.fichas, [{ id: 'cable_utp', label: 'UTP' }]).datos, datos);
});

test('a escala real cada equipo de un contenedor tiene lugar y ninguno se encima', () => {
  const lugares = Object.values(datos.containers).map(c => ({ id: c.id, estructura: estructuraPorTipo(c.typeId), nombre: c.name }));
  const equipos = Object.values(datos.devices).filter(d => d.containerId).map(d => ({
    id: d.id, modeloId: d.modelId, lugarId: d.containerId!, nombre: d.modelId, medidas: medidasEquipo(d.modelId, catalogo.fichas[d.modelId]) }));
  const { escena, sinLugar } = armarEscena(lugares, equipos);
  assert.deepEqual(sinLugar.map(e => e.nombre), []);
  assert.deepEqual(validarMontajes(escena), []);
});
