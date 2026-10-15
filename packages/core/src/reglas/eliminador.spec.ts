import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema, type FichaModelo } from '../ficha';
import { eliminadorDe } from './cable-par';

const carpeta = resolve(__dirname, '../../../db/catalogo/fichas');
const catalogo: FichaModelo[] = readdirSync(carpeta).filter(f => f.endsWith('.json'))
  .map(f => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(carpeta, f), 'utf8'))));
const ficha = (id: string) => catalogo.find(f => f.id === id)!;

describe('al agregar un equipo de un solo jack se sugiere su eliminador de fábrica', () => {
  test.each([
    ['mikrotik-hex-s-rb760igs', 'eliminador-hex-s-24v-1-2a'],
    ['mikrotik-rb4011igs-rm', 'eliminador-rb4011-24v-1-5a'],
    ['router-wisp-tl-wr840n', 'eliminador-tl-wr840n-9v-0-6a'],
  ])('%s → %s', (equipo, eliminador) => {
    expect(eliminadorDe(ficha(equipo), catalogo)?.id).toBe(eliminador);
  });

  test.each(['mikrotik-rbgpoe', 'eliminador-hex-s-24v-1-2a', 'panel-longi-hi-mo-x10-540w', 'ubiquiti-litebeam-m5-23'])(
    '%s no recibe eliminador', equipo => {
      expect(eliminadorDe(ficha(equipo), catalogo)).toBeUndefined();
    });

  test('un eliminador con voltaje fuera de la entrada no se usa', () => {
    const tplink = ficha('router-wisp-tl-wr840n');
    const de24 = { ...ficha('eliminador-tl-wr840n-9v-0-6a'), id: 'falso', puertos: ficha('eliminador-tl-wr840n-9v-0-6a').puertos.map(p => p.id.startsWith('dc') ? { ...p, v: 24 } : p) };
    expect(eliminadorDe(tplink, [de24])).toBeUndefined();
  });
});
