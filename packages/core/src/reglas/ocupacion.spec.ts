import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { validarDiagrama } from './motor';
import { cablesMaximos, puertosSobreocupados, validarOcupacion } from './ocupacion';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const hex = ficha('mikrotik-hex-s-rb760igs');
const rb = ficha('mikrotik-rb4011igs-rm');
const epmp = ficha('cambium-epmp-3000');
const bat = ficha('bateria-agm-12v-100ah-pl100d12v2');
const p = (f: typeof hex, id: string) => f.puertos.find(x => x.id === id)!;
const catalogo = [hex, rb, epmp, bat];
const equipos = [{ id: 'hex', modeloId: hex.id }, { id: 'rb', modeloId: rb.id }, { id: 'ap', modeloId: epmp.id }];
const primera = { id: 'c1', desde: 'rb', puertoDesde: 'eth2', hacia: 'hex', puertoHacia: 'eth2' };

test('un RJ45 admite un cable y el borne de batería varias zapatas', () => {
  expect(cablesMaximos(hex, p(hex, 'eth2'))).toBe(1);
  expect(cablesMaximos(bat, p(bat, 't-p'))).toBeGreaterThan(1);
});

test('rechaza un segundo cable en ether2 del hEX S (QA-01)', () => {
  const h = validarOcupacion([primera], { equipoId: 'ap', ficha: epmp, puerto: p(epmp, 'eth0') },
    { equipoId: 'hex', ficha: hex, puerto: p(hex, 'eth2') });
  expect(h).toMatchObject({ nivel: 'BLOQUEO', codigo: 'PUERTO_OCUPADO' });
  expect(h?.mensaje).toContain('eth2');
});

test('al editar, la conexión propia no cuenta como ocupación', () => {
  expect(validarOcupacion([primera], { equipoId: 'rb', ficha: rb, puerto: p(rb, 'eth2') },
    { equipoId: 'hex', ficha: hex, puerto: p(hex, 'eth2') }, 'c1')).toBeNull();
});

test('validarDiagrama bloquea solo la conexión de más en un puerto ocupado', () => {
  const segunda = { id: 'c2', desde: 'ap', puertoDesde: 'eth0', hacia: 'hex', puertoHacia: 'eth2' };
  expect([...puertosSobreocupados(catalogo, equipos, [primera, segunda]).keys()]).toEqual(['c2']);
  const r = validarDiagrama(catalogo, equipos, [primera, segunda], {});
  expect(r.get('c2')?.nivel).toBe('BLOQUEO');
  expect(r.get('c2')?.hallazgos[0].codigo).toBe('PUERTO_OCUPADO');
  expect(r.get('c1')?.hallazgos.some(h => h.codigo === 'PUERTO_OCUPADO')).toBe(false);
});
