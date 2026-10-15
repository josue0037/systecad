import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { bateriasEnCorto, validarCortocircuito } from './cortocircuito';
import { validarDiagrama } from './motor';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const bat = ficha('bateria-agm-12v-100ah-pl100d12v2');
const catalogo = [bat];
const equipos = [{ id: 'b1', modeloId: bat.id }, { id: 'b2', modeloId: bat.id }];
const cable = (id: string, desde: string, puertoDesde: string, hacia: string, puertoHacia: string) =>
  ({ id, desde, puertoDesde, hacia, puertoHacia });

const serie = cable('s1', 'b1', 't-p', 'b2', 't-n');
const cruce = cable('s2', 'b1', 't-n', 'b2', 't-p');
const paraleloP = cable('p1', 'b1', 't-p', 'b2', 't-p');
const paraleloN = cable('p2', 'b1', 't-n', 'b2', 't-n');

test('dos PL100D12V2 cruzadas (+ con − y − con +) están en corto', () => {
  expect([...bateriasEnCorto(catalogo, equipos, [serie, cruce])].sort()).toEqual(['b1', 'b2']);
  const r = validarDiagrama(catalogo, equipos, [serie, cruce], {});
  for (const id of ['s1', 's2']) {
    expect(r.get(id)?.nivel).toBe('BLOQUEO');
    expect(r.get(id)?.hallazgos[0].codigo).toBe('CORTOCIRCUITO');
  }
  expect(r.get('s1')?.hallazgos[0].mensaje).toContain('2 × AGM 100 Ah');
});

test('en serie y además en paralelo entre las mismas baterías es corto', () => {
  const r = validarDiagrama(catalogo, equipos, [serie, paraleloP, paraleloN], {});
  for (const id of ['s1', 'p1', 'p2']) expect(r.get(id)?.hallazgos[0].codigo).toBe('CORTOCIRCUITO');
});

test('serie sola y paralelo solo no son corto', () => {
  expect(bateriasEnCorto(catalogo, equipos, [serie]).size).toBe(0);
  expect(bateriasEnCorto(catalogo, equipos, [paraleloP, paraleloN]).size).toBe(0);
  const r = validarDiagrama(catalogo, equipos, [paraleloP, paraleloN], {});
  expect(r.get('p1')?.hallazgos.some(h => h.codigo === 'CORTOCIRCUITO')).toBe(false);
});

test('el cable que cierra el lazo se rechaza al crearlo', () => {
  expect(validarCortocircuito(catalogo, equipos, [serie], cruce)).toMatchObject({ nivel: 'BLOQUEO', codigo: 'CORTOCIRCUITO' });
  expect(validarCortocircuito(catalogo, equipos, [serie], paraleloP)).toMatchObject({ codigo: 'CORTOCIRCUITO' });
  expect(validarCortocircuito(catalogo, equipos, [paraleloP], paraleloN)).toBeNull();
  expect(validarCortocircuito(catalogo, equipos, [], serie)).toBeNull();
});

test('un banco de cuatro en serie-paralelo bien armado no es corto', () => {
  const cuatro = [...equipos, { id: 'b3', modeloId: bat.id }, { id: 'b4', modeloId: bat.id }];
  const cables = [
    cable('a', 'b1', 't-p', 'b2', 't-n'), cable('b', 'b3', 't-p', 'b4', 't-n'),
    cable('c', 'b1', 't-n', 'b3', 't-n'), cable('d', 'b2', 't-p', 'b4', 't-p'),
  ];
  expect(bateriasEnCorto(catalogo, cuatro, cables).size).toBe(0);
  expect(validarCortocircuito(catalogo, cuatro, cables, cable('e', 'b1', 't-n', 'b4', 't-p'))).toMatchObject({ codigo: 'CORTOCIRCUITO' });
});
