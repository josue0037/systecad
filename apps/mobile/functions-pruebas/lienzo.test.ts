// Posiciones del lienzo: node --test functions-pruebas/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { alLienzoVisible } from '../src/topology-app/utils/posiciones.ts';

test('lo que quedó a la izquierda o arriba vuelve al lienzo sin deformar el acomodo', () => {
  const datos = {
    buildings: { b: { id: 'b', x: 100, y: -40 } },
    containers: { c: { id: 'c', x: 500, y: 200 }, dentro: { id: 'dentro', x: 3, y: 4, buildingId: 'b' } },
    devices: { d: { id: 'd', x: -300, y: 50 }, anidado: { id: 'anidado', x: -900, y: -900, containerId: 'c' } },
  };
  const { datos: r, recuperados } = alLienzoVisible(datos);
  assert.equal(recuperados, 2);
  assert.deepEqual([r.devices.d.x, r.devices.d.y], [0, 90]);
  assert.deepEqual([r.buildings.b.x, r.buildings.b.y], [400, 0]);
  assert.deepEqual([r.containers.c.x, r.containers.c.y], [800, 240]);
  // lo anidado fluye dentro de su caja: no se toca
  assert.deepEqual(r.containers.dentro, datos.containers.dentro);
  assert.deepEqual(r.devices.anidado, datos.devices.anidado);
});

test('si todo está a la vista no cambia nada', () => {
  const datos = { buildings: {}, containers: {}, devices: { d: { id: 'd', x: 0, y: 10 } } };
  const r = alLienzoVisible(datos);
  assert.equal(r.recuperados, 0);
  assert.equal(r.datos, datos);
});

test('el detalle se mantiene hasta 20 % en el teléfono y hasta 30 % en la laptop', async () => {
  const { nivelDetalle, grosorEnPantalla } = await import('../src/topology-app/utils/nivelDetalle.ts');
  assert.equal(nivelDetalle(1, true), 'cerca');
  assert.equal(nivelDetalle(0.6, false), 'cerca');
  assert.equal(nivelDetalle(0.3, false), 'medio');
  assert.equal(nivelDetalle(0.3, true), 'medio');
  assert.equal(nivelDetalle(0.2, true), 'medio');
  assert.equal(nivelDetalle(0.2, false), 'lejos');
  assert.equal(nivelDetalle(0.25, false), 'lejos');
  assert.equal(nivelDetalle(0.1, true), 'lejos');
  // un cable de 3 px mide al menos 2.5 px en pantalla al alejar, y no cambia de cerca
  assert.equal(grosorEnPantalla(3, 1, 2.5), 3);
  assert.equal(grosorEnPantalla(3, 0.2, 2.5) * 0.2, 2.5);
});
