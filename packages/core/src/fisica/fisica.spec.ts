import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import {
  ESCENA_IMAGEN_ENCARGADO, MEDIDAS_EQUIPO, MM_POR_U, cajaMontaje, escalaPantalla, limitesEscena, textoMedida, validarMontajes, type Escena,
} from './index';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');

test('cada equipo con medidas existe en el catálogo', () => {
  for (const id of Object.keys(MEDIDAS_EQUIPO))
    expect(FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${id}.json`), 'utf8'))).id).toBe(id);
});

test('la escena de la imagen del encargado no tiene encimados ni equipos fuera', () => {
  expect(validarMontajes(ESCENA_IMAGEN_ENCARGADO)).toEqual([]);
  const { ancho, alto } = limitesEscena(ESCENA_IMAGEN_ENCARGADO);
  expect(alto).toBeGreaterThanOrEqual(3000);
  expect(ancho).toBeGreaterThan(4500);
});

test('un RB4011 ocupa 1U de 44.45 mm a lo ancho del riel de 19"', () => {
  const rb = ESCENA_IMAGEN_ENCARGADO.montajes.find(m => m.id === 'RB4011 1')!;
  const caja = cajaMontaje(ESCENA_IMAGEN_ENCARGADO, rb);
  expect(caja.alto).toBeCloseTo(MM_POR_U);
  expect(caja.ancho).toBeCloseTo(482.6);
});

test('dos equipos en la misma U se marcan como encimados', () => {
  const escena: Escena = { ...ESCENA_IMAGEN_ENCARGADO, montajes: [
    { id: 'a', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 5 } },
    { id: 'b', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 5 } },
  ] };
  expect(validarMontajes(escena).map(h => h.codigo)).toEqual(['ENCIMADOS']);
});

test('un equipo fuera del rack o del gabinete no cabe', () => {
  const escena: Escena = { ...ESCENA_IMAGEN_ENCARGADO, montajes: [
    { id: 'arriba', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 25 } },
    { id: 'orilla', modeloId: 'inversor-ipower-280w-ip35011', estructuraId: 'gabinete', posicion: { xMm: 300, yMm: 30 } },
  ] };
  expect(validarMontajes(escena).map(h => [h.codigo, h.montajes[0]])).toEqual([['NO_CABE', 'arriba'], ['NO_CABE', 'orilla']]);
});

test('barra de escala redonda y razón 1:N con px de 96 ppp', () => {
  const e = escalaPantalla(0.2);
  expect(e.barraMm).toBe(500);
  expect(e.barraPx).toBeCloseTo(100);
  expect(e.razon).toBeCloseTo(18.9, 1);
  expect(textoMedida(3000)).toBe('3 m');
  expect(textoMedida(445)).toBe('44.5 cm');
});
