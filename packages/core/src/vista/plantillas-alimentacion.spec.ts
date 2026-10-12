import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema, type FichaModelo } from '../ficha';
import { planoAlimentacion, tituloAlimentacion } from './plantillas-alimentacion';

const ficha = (slug: string): FichaModelo => FichaModeloSchema.parse(JSON.parse(readFileSync(
  resolve(__dirname, '../../../db/catalogo/fichas', `${slug}.json`), 'utf8')));

test('la regleta dibuja su entrada y sus seis tomas en una sola fila', () => {
  const plano = planoAlimentacion(ficha('regleta-6-tomas'));

  const filas = new Set(plano.puertos.map(p => p.ancla.y));

  expect(plano.puertos).toHaveLength(7);
  expect(filas.size).toBe(1);
});

test('la línea CD reparte sus doce bornes en dos filas iguales', () => {
  const plano = planoAlimentacion(ficha('linea-cd-bateria-solar'));

  const porFila = new Map<number, number>();
  for (const p of plano.puertos) porFila.set(p.ancla.y, (porFila.get(p.ancla.y) ?? 0) + 1);

  expect([...porFila.values()]).toEqual([6, 6]);
});

test.each(['regleta-6-tomas', 'linea-cd-bateria-solar', 'linea-cfe', 'eliminador-hex-s-24v-1-2a'])(
  'los puertos de %s quedan dentro de la carcasa', slug => {
    const plano = planoAlimentacion(ficha(slug));
    const { x, ancho } = plano.carcasa;

    for (const p of plano.puertos) {
      expect(p.x).toBeGreaterThanOrEqual(x);
      expect(p.x + p.ancho).toBeLessThanOrEqual(x + ancho);
    }
  });

test('el título se recorta para caber en la carcasa', () => {
  const modelo = ficha('eliminador-hex-s-24v-1-2a');
  const plano = planoAlimentacion(modelo);

  const titulo = tituloAlimentacion(modelo.modelo, plano.carcasa.ancho, 14);

  expect(titulo.endsWith('…')).toBe(true);
  expect(titulo.length * 14 * 0.6).toBeLessThanOrEqual(plano.carcasa.ancho - 16);
});

test('un título corto se conserva completo', () => {
  expect(tituloAlimentacion('Contacto doble', 236, 14)).toBe('Contacto doble');
});
