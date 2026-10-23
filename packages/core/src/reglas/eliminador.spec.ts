import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema, type FichaModelo } from '../ficha';
import { eliminadorDe, entradaJackUnica } from './cable-par';

const carpeta = resolve(__dirname, '../../../db/catalogo/fichas');
const catalogo: FichaModelo[] = readdirSync(carpeta).filter(f => f.endsWith('.json'))
  .map(f => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(carpeta, f), 'utf8'))));
const ficha = (id: string) => catalogo.find(f => f.id === id)!;

describe('al agregar un equipo de un solo jack se sugiere su eliminador de fábrica', () => {
  test.each([
    ['mikrotik-hex-s-rb760igs', 'eliminador-hex-s-24v-1-2a'],
    ['mikrotik-rb4011igs-rm', 'eliminador-rb4011-24v-1-5a'],
    ['router-wisp-tl-wr840n', 'eliminador-tl-wr840n-9v-0-6a'],
    ['mikrotik-hap-lite-rb941-2nd', 'eliminador-hap-lite-5v-0-7a'],
    ['switch-8p-metalico-ls108g', 'eliminador-ls108g-5v-0-6a'],
    ['onu-gpon-n300-xn020g3', 'eliminador-xn020-g3v-12v-0-6a'],
    ['onu-xpon-ac1200-xc220g3', 'eliminador-xc220-g3-12v-1a'],
    ['olt-deltastream-1p-ds-p7001-01', 'eliminador-ds-p7001-01-12v-1-5a'],
    ['ruijie-rg-eg1510xs-sdwan', 'eliminador-rg-eg209gs-12v-1-5a'],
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

  // El RBGPOE no trae fuente: el voltaje que entra es el que sale por PoE.
  const SIN_ELIMINADOR_DE_FABRICA = ['mikrotik-rbgpoe'];

  test('todo equipo de un solo jack tiene su eliminador en el catálogo', () => {
    const sinEliminador = catalogo
      .filter(f => f.rol !== 'eliminador' && entradaJackUnica(f) && !SIN_ELIMINADOR_DE_FABRICA.includes(f.id))
      .filter(f => !eliminadorDe(f, catalogo))
      .map(f => f.id);
    expect(sinEliminador).toEqual([]);
  });
});
