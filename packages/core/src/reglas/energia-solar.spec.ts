import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { estadoEquipos } from '../vista';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama } from './magnitudes';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const nuevas = ['panel-epcom-150w-epl15012', 'panel-flexible-520w-epl52072m10', 'panel-longi-hi-mo-x10-645w-bifacial',
  'panel-topcon-bifacial-620w', 'panel-bifacial-tipo-n-710w', 'bateria-gel-opzv-12v-200ah-pg12200',
  'bateria-lifepo4-12v-200ah-li200a12cv', 'mppt-30a-voc100-xtra3210n', 'inversor-ipower-800w-ip100011',
  'centro-carga-cd-800v-supresor-pl16acd'];
const fichas = nuevas.map(ficha);
const e = (id: string, modeloId: string): DispositivoDiagrama => ({ id, modeloId });
const c = (desde: string, puertoDesde: string, hacia: string, puertoHacia: string): ConexionDiagrama =>
  ({ id: `${desde}.${puertoDesde}>${hacia}.${puertoHacia}`, desde, puertoDesde, hacia, puertoHacia });
const par = (desde: string, a: string, hacia: string, b: string) =>
  [c(desde, `${a}-p`, hacia, `${b}-p`), c(desde, `${a}-n`, hacia, `${b}-n`)];

/** Paneles de 645 W en serie → pastilla de CD → XTRA3210N → LiFePO4 de 200 Ah. */
function arreglo(paneles: number) {
  const ids = Array.from({ length: paneles }, (_, i) => `p${i}`);
  const equipos = [...ids.map(id => e(id, 'panel-longi-hi-mo-x10-645w-bifacial')), e('kit', 'centro-carga-cd-800v-supresor-pl16acd'),
    { ...e('mppt', 'mppt-30a-voc100-xtra3210n'), ajustes: { perfilBateria: 'lifepo4' } }, e('bat', 'bateria-lifepo4-12v-200ah-li200a12cv')];
  const serie = ids.slice(1).map((id, i) => c(ids[i], 'pv-n', id, 'pv-p'));
  const cables = [...serie, c(ids[0], 'pv-p', 'kit', 'pv-p'), c(ids[paneles - 1], 'pv-n', 'kit', 'pv-n'),
    ...par('kit', 'out', 'mppt', 'pv'), ...par('mppt', 'bat', 'bat', 't')];
  return { equipos, cables };
}

test('las 10 fichas de energía y solar se leen con el esquema', () => {
  expect(fichas.map(f => f.id)).toEqual(nuevas);
});

test('el Voc de los paneles llega al controlador a través de la pastilla de CD', () => {
  const { equipos, cables } = arreglo(1);
  const magnitudes = calcularMagnitudes(fichas, equipos, cables);
  expect(magnitudes.get('kit')?.vocEntrada).toBe(49.62);
  expect(magnitudes.get('mppt')?.vocEntrada).toBe(49.62);
});

test('XTRA3210N: dos paneles de 645 W en serie avisan y tres se bloquean', () => {
  const niveles = (n: number) => {
    const { equipos, cables } = arreglo(n);
    return estadoEquipos(fichas, equipos, cables).get('mppt')?.alarmas.map(a => a.nivel) ?? [];
  };
  expect(niveles(1)).not.toContain('BLOQUEO');
  expect(niveles(2)).toContain('AVISO');
  expect(niveles(2)).not.toContain('BLOQUEO');
  expect(niveles(3)).toContain('BLOQUEO');
});

test('el inversor de 800 W da CA desde la LiFePO4 cargada por el sol', () => {
  const { equipos, cables } = arreglo(1);
  const todo = [...equipos, e('inv', 'inversor-ipower-800w-ip100011')];
  const conInversor = [...cables, ...par('bat', 't', 'inv', 'dc')];
  const inversor = estadoEquipos(fichas, todo, conInversor).get('inv');
  expect(inversor?.salidas.ac).toBe(true);
  expect(inversor?.alarmas ?? []).toEqual([]);
});
