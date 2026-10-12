import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema, type FichaModelo } from '../ficha';
import { conductorHermano, conductoresDeCable, esConductorOculto } from './cable-par';

const ficha = (slug: string): FichaModelo => FichaModeloSchema.parse(JSON.parse(readFileSync(
  resolve(__dirname, '../../../db/catalogo/fichas', `${slug}.json`), 'utf8')));
const puerto = (f: FichaModelo, id: string) => f.puertos.find(p => p.id === id)!;
const ids = (pares: ReturnType<typeof conductoresDeCable>) => pares.map(([a, b]) => `${a.id}>${b.id}`);

const eliminador = ficha('eliminador-hex-s-24v-1-2a'), hex = ficha('mikrotik-hex-s-rb760igs');
const mppt = ficha('mppt-40a-voc100-xtra4210n'), bateria = ficha('bateria-agm-12v-100ah-pl100d12v2');
const fichas = new Map([['eli', eliminador], ['hex', hex], ['mppt', mppt], ['bat', bateria]]);
const fichaDe = (equipoId: string) => fichas.get(equipoId);

test('un cable con plug entre dos jacks lleva los dos polos', () => {
  const pares = conductoresDeCable(
    { ficha: eliminador, puerto: puerto(eliminador, 'dc-p') }, { ficha: hex, puerto: puerto(hex, 'dc-p') });

  expect(ids(pares)).toEqual(['dc-p>dc-p', 'dc-n>dc-n']);
});

test('empezar por el polo negativo del jack da el mismo cable completo', () => {
  const pares = conductoresDeCable(
    { ficha: eliminador, puerto: puerto(eliminador, 'dc-n') }, { ficha: hex, puerto: puerto(hex, 'dc-n') });

  expect(ids(pares)).toEqual(['dc-n>dc-n', 'dc-p>dc-p']);
});

test('del jack a los bornes del controlador: un cable adaptador con sus dos puntas', () => {
  const pares = conductoresDeCable(
    { ficha: mppt, puerto: puerto(mppt, 'out-p') }, { ficha: hex, puerto: puerto(hex, 'dc-p') });

  expect(ids(pares)).toEqual(['out-p>dc-p', 'out-n>dc-n']);
});

test('si se toca el borne equivocado, el cable completo queda invertido para que la regla lo bloquee', () => {
  const pares = conductoresDeCable(
    { ficha: mppt, puerto: puerto(mppt, 'out-n') }, { ficha: hex, puerto: puerto(hex, 'dc-p') });

  expect(ids(pares)).toEqual(['out-n>dc-p', 'out-p>dc-n']);
});

test('entre bornes sin jack cada conductor sigue siendo un cable aparte', () => {
  const pares = conductoresDeCable(
    { ficha: mppt, puerto: puerto(mppt, 'bat-p') }, { ficha: bateria, puerto: puerto(bateria, 't-p') });

  expect(ids(pares)).toEqual(['bat-p>t-p']);
});

test('un puerto de datos nunca arrastra un segundo conductor', () => {
  const pares = conductoresDeCable(
    { ficha: hex, puerto: puerto(hex, 'eth2') }, { ficha: hex, puerto: puerto(hex, 'eth3') });

  expect(pares).toHaveLength(1);
});

describe('conductor hermano de un cable ya dibujado', () => {
  const positivo = { id: 'c1', desde: 'eli', puertoDesde: 'dc-p', hacia: 'hex', puertoHacia: 'dc-p' };
  const negativo = { id: 'c2', desde: 'eli', puertoDesde: 'dc-n', hacia: 'hex', puertoHacia: 'dc-n' };
  const invertido = { id: 'c3', desde: 'hex', puertoDesde: 'dc-n', hacia: 'eli', puertoHacia: 'dc-n' };
  const suelto = { id: 'c4', desde: 'mppt', puertoDesde: 'bat-p', hacia: 'bat', puertoHacia: 't-p' };
  const sueltoNeg = { id: 'c5', desde: 'mppt', puertoDesde: 'bat-n', hacia: 'bat', puertoHacia: 't-n' };

  test('encuentra el otro polo del mismo cable con plug', () => {
    expect(conductorHermano(positivo, [positivo, negativo, suelto], fichaDe)?.id).toBe('c2');
    expect(conductorHermano(negativo, [positivo, negativo, suelto], fichaDe)?.id).toBe('c1');
  });

  test('lo encuentra aunque se haya dibujado en sentido contrario', () => {
    expect(conductorHermano(positivo, [positivo, invertido], fichaDe)?.id).toBe('c3');
  });

  test('dos cables de borne a borne no son hermanos', () => {
    expect(conductorHermano(suelto, [suelto, sueltoNeg], fichaDe)).toBeUndefined();
  });

  test('entre dos jacks solo se dibuja un trazo: el negativo queda oculto', () => {
    expect(esConductorOculto(negativo, [positivo, negativo], fichaDe)).toBe(true);
    expect(esConductorOculto(positivo, [positivo, negativo], fichaDe)).toBe(false);
  });

  test('un negativo sin su positivo sí se dibuja', () => {
    expect(esConductorOculto(negativo, [negativo], fichaDe)).toBe(false);
  });

  test('hacia bornes se ven las dos puntas del cable adaptador', () => {
    const p = { id: 'a', desde: 'mppt', puertoDesde: 'out-p', hacia: 'hex', puertoHacia: 'dc-p' };
    const n = { id: 'b', desde: 'mppt', puertoDesde: 'out-n', hacia: 'hex', puertoHacia: 'dc-n' };

    expect(conductorHermano(p, [p, n], fichaDe)?.id).toBe('b');
    expect(esConductorOculto(n, [p, n], fichaDe)).toBe(false);
  });
});
