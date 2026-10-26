// Visor de fotos: node --test functions-pruebas/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { ajustada, alternar, limitar, mover, VISTA_INICIAL, ZOOM_DOBLE, ZOOM_MAX, zoomEn } from '../src/topology-app/utils/vistaFoto.ts';

const caja = { ancho: 400, alto: 300 };
// foto horizontal 2000×1000: ajustada queda de 400×200, con franjas arriba y abajo
const mostrada = ajustada({ ancho: 2000, alto: 1000 }, caja);

test('la foto se ajusta sin deformarse y, sin medidas, ocupa el recuadro', () => {
  assert.deepEqual(mostrada, { ancho: 400, alto: 200 });
  assert.deepEqual(ajustada(null, caja), caja);
});

test('sin zoom no se puede arrastrar', () => {
  assert.deepEqual(mover(VISTA_INICIAL, 80, -50, mostrada, caja), VISTA_INICIAL);
});

test('con zoom el arrastre llega hasta la orilla de la foto y no más', () => {
  const v = { escala: 2, x: 0, y: 0 };
  // a 200 % la foto mide 800×400: sobran 200 px por lado a lo ancho y 50 px a lo alto
  assert.deepEqual(mover(v, 1000, 1000, mostrada, caja), { escala: 2, x: 200, y: 50 });
  assert.deepEqual(mover(v, -1000, -1000, mostrada, caja), { escala: 2, x: -200, y: -50 });
  assert.deepEqual(mover(v, 30, 10, mostrada, caja), { escala: 2, x: 30, y: 10 });
});

test('el zoom deja fijo el punto bajo el dedo o el puntero', () => {
  const punto = { x: 100, y: 40 };
  const v = zoomEn(VISTA_INICIAL, 2, punto, mostrada, caja);
  assert.equal(v.escala, 2);
  // el punto de la foto que estaba en (100, 40) sigue en (100, 40)
  const original = { x: (punto.x - VISTA_INICIAL.x) / 1, y: (punto.y - VISTA_INICIAL.y) / 1 };
  assert.deepEqual({ x: original.x * v.escala + v.x, y: original.y * v.escala + v.y }, punto);
});

test('el zoom se queda entre 100 % y 500 %, y al alejar la foto vuelve al centro', () => {
  assert.equal(zoomEn(VISTA_INICIAL, 50, { x: 0, y: 0 }, mostrada, caja).escala, ZOOM_MAX);
  const lejos = zoomEn({ escala: 3, x: 300, y: 100 }, 0.1, { x: 0, y: 0 }, mostrada, caja);
  assert.deepEqual(lejos, VISTA_INICIAL);
  assert.deepEqual(limitar({ escala: 0.5, x: 10, y: 10 }, mostrada, caja), VISTA_INICIAL);
});

test('el doble toque acerca y el segundo vuelve a la foto completa', () => {
  const cerca = alternar(VISTA_INICIAL, { x: 0, y: 0 }, mostrada, caja);
  assert.equal(cerca.escala, ZOOM_DOBLE);
  assert.deepEqual(alternar(cerca, { x: 50, y: 50 }, mostrada, caja), VISTA_INICIAL);
});
