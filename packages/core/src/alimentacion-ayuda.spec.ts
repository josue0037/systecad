import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from './ficha';
import { describirAlimentacion } from './alimentacion-ayuda';

const dir = resolve(__dirname, '../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));

test('explica la cadena CA → eliminador → hEX S con ajustes reales', () => {
  expect(describirAlimentacion(ficha('linea-cfe'), { voltaje: '220' }).pasos.join(' ')).toContain('220 V');
  expect(describirAlimentacion(ficha('eliminador-hex-s-24v-1-2a')).pasos.join(' ')).toContain('24 V');
  expect(describirAlimentacion(ficha('mikrotik-hex-s-rb760igs')).pasos.join(' ')).toContain('DC');
});

test('advierte par positivo/negativo y no inventa corriente desconocida', () => {
  const cd = describirAlimentacion(ficha('linea-cd-bateria-solar'));
  expect(cd.advertencia).toMatch(/positivo.*negativo/i);
  expect(describirAlimentacion(ficha('inyector-cambium-force130-24v')).pasos.join(' ')).not.toMatch(/\d+(\.\d+)? A/);
});
