import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { calcularMagnitudes } from './magnitudes';
import { validarConexion, validarDiagrama } from './motor';

// Casos de la auditoría contra hojas técnicas (15 oct 2026).
const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const p = (f: ReturnType<typeof ficha>, id: string) => f.puertos.find(x => x.id === id)!;
const panel = ficha('panel-longi-hi-mo-x10-540w');
const xtra = ficha('mppt-40a-voc100-xtra4210n');
const pl100 = ficha('bateria-agm-12v-100ah-pl100d12v2');
const pl120 = ficha('bateria-agm-12v-120ah-pl120d12v2');

function arreglo(n: number) {
  const equipos = [{ id: 'm', modeloId: xtra.id }, { id: 'b', modeloId: pl100.id },
    ...Array.from({ length: n }, (_, i) => ({ id: `p${i}`, modeloId: panel.id }))];
  const cables = [
    { id: 'bp', desde: 'm', puertoDesde: 'bat-p', hacia: 'b', puertoHacia: 't-p' },
    { id: 'bn', desde: 'm', puertoDesde: 'bat-n', hacia: 'b', puertoHacia: 't-n' },
    ...Array.from({ length: n - 1 }, (_, i) => ({ id: `s${i}`, desde: `p${i}`, puertoDesde: 'pv-n', hacia: `p${i + 1}`, puertoHacia: 'pv-p' })),
    { id: 'pvp', desde: 'p0', puertoDesde: 'pv-p', hacia: 'm', puertoHacia: 'pv-p' },
    { id: 'pvn', desde: `p${n - 1}`, puertoDesde: 'pv-n', hacia: 'm', puertoHacia: 'pv-n' },
  ];
  return { equipos, cables };
}

test('suma el Voc de los paneles en serie en la entrada del controlador', () => {
  const { equipos, cables } = arreglo(2);
  expect(calcularMagnitudes([panel, xtra, pl100], equipos, cables).get('m')?.vocEntrada).toBeCloseTo(89.76);
});

test('tres paneles de 540 W en serie rebasan los 100 V del XTRA4210N', () => {
  const dos = arreglo(2), tres = arreglo(3);
  const ok = validarDiagrama([panel, xtra, pl100], dos.equipos, dos.cables, {});
  expect(ok.get('pvp')?.hallazgos.some(h => h.codigo === 'VOC_EXCEDIDO')).toBe(false);
  const r = validarDiagrama([panel, xtra, pl100], tres.equipos, tres.cables, {});
  for (const id of ['pvp', 'pvn']) expect(r.get(id)?.hallazgos[0]).toMatchObject({ nivel: 'BLOQUEO', codigo: 'VOC_EXCEDIDO' });
  expect(r.get('pvp')?.hallazgos[0].mensaje).toContain('134.64 V');
});

test('la batería no se conecta a la salida LOAD del controlador', () => {
  const r = validarConexion({ modelo: pl100, puerto: p(pl100, 't-p'), equipoId: 'b' }, { modelo: xtra, puerto: p(xtra, 'out-p'), equipoId: 'm' });
  expect(r.hallazgos[0]).toMatchObject({ nivel: 'BLOQUEO', codigo: 'BATERIA_EN_CARGA' });
  const bat = validarConexion({ modelo: pl100, puerto: p(pl100, 't-p'), equipoId: 'b' }, { modelo: xtra, puerto: p(xtra, 'bat-p'), equipoId: 'm' });
  expect(bat.nivel).toBe('AVISO');
});

test('PL100 (T4) con PL120 (M8) en paralelo es aviso de mezcla, no bloqueo por terminal', () => {
  const r = validarConexion({ modelo: pl100, puerto: p(pl100, 't-p'), equipoId: 'a' }, { modelo: pl120, puerto: p(pl120, 't-p'), equipoId: 'b' });
  expect(r.nivel).toBe('AVISO');
  expect(r.hallazgos.map(h => h.codigo)).toEqual(['MEZCLA_BANCO']);
  const serie = validarConexion({ modelo: pl100, puerto: p(pl100, 't-p'), equipoId: 'a' }, { modelo: pl120, puerto: p(pl120, 't-n'), equipoId: 'b' });
  expect(serie.hallazgos[0].codigo).toBe('SERIE_MEZCLA');
});

test('voltajes máximos de PoE según el fabricante', () => {
  expect(p(ficha('ubiquiti-litebeam-m5-23'), 'eth0').vmax).toBe(27);
  expect(p(ficha('ubiquiti-powerbeam-m2-400'), 'eth0').vmax).toBe(27);
  expect(p(ficha('cambium-epmp-force-130'), 'eth0').vmax).toBe(28);
  expect(p(ficha('inversor-ipower-280w-ip35011'), 'dc-p').v).toEqual([10.8, 16]);
});
