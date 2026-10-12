import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { calcularPresupuestos } from './presupuesto';
import { validarDiagrama } from './motor';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));

test('suma cargas tras regleta y advierte si exceden la capacidad compartida', () => {
  const red = ficha('linea-cfe'), regleta = ficha('regleta-6-tomas'), fuente = ficha('eliminador-hex-s-24v-1-2a');
  const limitada = { ...regleta, puertos: regleta.puertos.map(p => p.id === 'ac-in' ? { ...p, imax: 0.1 } : p) };
  const catalogo = [red, limitada, fuente];
  const equipos = [{ id: 'red', modeloId: red.id }, { id: 'toma', modeloId: regleta.id }, { id: 'fuente', modeloId: fuente.id }];
  const cables = [{ id: 'a', desde: 'red', puertoDesde: 'ac-out-1', hacia: 'toma', puertoHacia: 'ac-in' },
    { id: 'b', desde: 'toma', puertoDesde: 'ac-out-1', hacia: 'fuente', puertoHacia: 'ac-in' }];
  const presupuestos = calcularPresupuestos(catalogo, equipos, cables);
  expect(presupuestos.get('toma')?.usadaW).toBeCloseTo(28.8);
  expect(presupuestos.get('toma')?.disponibleW).toBeCloseTo(12.7);
  expect(validarDiagrama(catalogo, equipos, cables, {}).get('b')?.hallazgos.some(h => h.codigo === 'PRESUPUESTO_CORRIENTE')).toBe(true);
});
