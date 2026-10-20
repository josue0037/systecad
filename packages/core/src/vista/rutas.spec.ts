import { SEPARACION_CARRIL, muestrearRuta, rutasOrtogonales, trazoRuta } from './rutas';

test('un cable mayormente horizontal va en tres tramos rectos', () => {
  const [r] = rutasOrtogonales([{ id: 'c', a: { x: 0, y: 0 }, b: { x: 200, y: 60 } }]);
  expect(r.puntos).toEqual([{ x: 0, y: 0 }, { x: 100, y: 0 }, { x: 100, y: 60 }, { x: 200, y: 60 }]);
  for (let i = 1; i < r.puntos.length; i++)
    expect(r.puntos[i].x === r.puntos[i - 1].x || r.puntos[i].y === r.puntos[i - 1].y).toBe(true);
});

test('dos cables con el mismo recorrido se separan un carril', () => {
  const [a, b] = rutasOrtogonales([
    { id: 'pos', a: { x: 0, y: 0 }, b: { x: 200, y: 80 } },
    { id: 'neg', a: { x: 0, y: 10 }, b: { x: 200, y: 90 } },
  ]);
  expect(Math.abs(a.puntos[1].x - b.puntos[1].x)).toBe(SEPARACION_CARRIL);
});

test('cables que no se cruzan pueden compartir la misma línea central', () => {
  const [a, b] = rutasOrtogonales([
    { id: 'arriba', a: { x: 0, y: 0 }, b: { x: 200, y: 20 } },
    { id: 'abajo', a: { x: 0, y: 300 }, b: { x: 200, y: 320 } },
  ]);
  expect(a.puntos[1].x).toBe(b.puntos[1].x);
});

test('un cable recto no lleva codos y el trazo usa esquinas redondeadas', () => {
  const [r] = rutasOrtogonales([{ id: 'c', a: { x: 0, y: 50 }, b: { x: 100, y: 50 } }]);
  expect(r.puntos).toHaveLength(2);
  const [codo] = rutasOrtogonales([{ id: 'c', a: { x: 0, y: 0 }, b: { x: 100, y: 100 } }]);
  expect(trazoRuta(codo.puntos)).toContain('Q');
  expect(muestrearRuta(codo.puntos, 10).length).toBeGreaterThan(15);
});
