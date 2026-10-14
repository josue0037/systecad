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

test('un equipo que usa justo lo que da su fuente no sale como excedido (9 V × 0.6 A = 5.4 W)', () => {
  const red = ficha('linea-cfe'), fuente = ficha('eliminador-tl-wr840n-9v-0-6a'), router = ficha('router-wisp-tl-wr840n');
  const equipos = [{ id: 'red', modeloId: red.id }, { id: 'fuente', modeloId: fuente.id }, { id: 'router', modeloId: router.id }];
  const cables = [{ id: 'ca', desde: 'red', puertoDesde: 'ac-out-1', hacia: 'fuente', puertoHacia: 'ac-in' },
    { id: 'mas', desde: 'fuente', puertoDesde: 'dc-p', hacia: 'router', puertoHacia: 'dc-p' },
    { id: 'menos', desde: 'fuente', puertoDesde: 'dc-n', hacia: 'router', puertoHacia: 'dc-n' }];
  const codigos = [...validarDiagrama([red, fuente, router], equipos, cables, {}).values()].flatMap(r => r.hallazgos.map(h => h.codigo));
  expect(codigos).not.toContain('PRESUPUESTO_CORRIENTE');
});
