import { posicionMenu } from './posicion-menu';

test('el menú permanece visible en las cuatro esquinas de 531 × 600 px', () => {
  for (const punto of [{ x: 0, y: 0 }, { x: 530, y: 0 }, { x: 0, y: 599 }, { x: 530, y: 599 }]) {
    const posicion = posicionMenu(punto, { ancho: 531, alto: 600 }, { ancho: 200, alto: 150 });
    expect(posicion.x).toBeGreaterThanOrEqual(8);
    expect(posicion.y).toBeGreaterThanOrEqual(8);
    expect(posicion.x + 200).toBeLessThanOrEqual(523);
    expect(posicion.y + 150).toBeLessThanOrEqual(592);
  }
});

test('el menú queda cerca del tap también en una pantalla de 390 px', () => {
  const posicion = posicionMenu({ x: 195, y: 300 }, { ancho: 390, alto: 640 }, { ancho: 200, alto: 150 });
  expect(Math.abs(posicion.x + 100 - 195)).toBeLessThanOrEqual(1);
  expect(Math.abs(posicion.y + 20 - 300)).toBeLessThanOrEqual(1);
});
