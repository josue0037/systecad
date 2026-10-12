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

test('la línea CD reparte sus catorce bornes en dos filas iguales', () => {
  const plano = planoAlimentacion(ficha('linea-cd-bateria-solar'));

  const porFila = new Map<number, number>();
  for (const p of plano.puertos) porFila.set(p.ancla.y, (porFila.get(p.ancla.y) ?? 0) + 1);

  expect([...porFila.values()]).toEqual([7, 7]);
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

describe('el eliminador muestra una sola salida: su plug', () => {
  const plano = planoAlimentacion(ficha('eliminador-hex-s-24v-1-2a'));
  const de = (id: string) => plano.puertos.find(p => p.id === id)!;

  test('los dos polos del plug ocupan el mismo lugar', () => {
    expect({ x: de('dc-n').x, y: de('dc-n').y }).toEqual({ x: de('dc-p').x, y: de('dc-p').y });
    expect(Math.abs(de('dc-n').ancla.x - de('dc-p').ancla.x)).toBeLessThanOrEqual(6);
    expect(de('dc-n').ancla.y).toBe(de('dc-p').ancla.y);
  });

  test('a la vista quedan dos conectores: la clavija de CA y el plug', () => {
    const lugares = new Set(plano.puertos.map(p => `${p.x},${p.y}`));

    expect(lugares.size).toBe(2);
  });

  test('el plug lleva un solo rótulo', () => {
    const rotulos = plano.rotulos.map(r => r.id);

    expect(rotulos).toContain('puerto:dc-p');
    expect(rotulos).not.toContain('puerto:dc-n');
    expect(plano.rotulos.find(r => r.id === 'puerto:dc-p')!.texto).toBe('plug CD');
  });
});

test('los bornes del convertidor siguen separados: ahí sí van dos puntas', () => {
  const plano = planoAlimentacion(ficha('convertidor-cd-12-24'));

  const lugares = new Set(plano.puertos.map(p => `${p.x},${p.y}`));

  expect(lugares.size).toBe(plano.puertos.length);
});
