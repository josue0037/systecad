import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { validarDiagrama } from './motor';
import type { Nivel } from './tipos';

const carpeta = resolve(__dirname, '../../../db/catalogo/fichas');
const slugs = {
  xtra: 'mppt-40a-voc100-xtra4210n', tracer: 'mppt-80a-voc200-tracer8420an',
  npb: 'cargador-npb-240-12tb-13-5a', li: 'bateria-lifepo4-12v-100ah-li10012c',
  pl100: 'bateria-agm-12v-100ah-pl100d12v2',
} as const;
type Clave = keyof typeof slugs;
const fichas = Object.fromEntries(Object.entries(slugs).map(([clave, slug]) =>
  [clave, FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(carpeta, `${slug}.json`), 'utf8')))])) as Record<Clave, ReturnType<typeof FichaModeloSchema.parse>>;

type Caso = [number, string, Clave, string, Clave, string, Record<string, string> | undefined, Nivel | null, boolean];
const casos: Caso[] = [
  [1, 'XTRA Sealed → LiFePO4', 'xtra', 'bat-p', 'li', 't-p', undefined, 'BLOQUEO', true],
  [2, 'XTRA LiFePO4 → LiFePO4', 'xtra', 'bat-p', 'li', 't-p', { perfilBateria: 'lifepo4' }, 'AVISO', false],
  [3, 'Tracer Sealed → LiFePO4', 'tracer', 'bat-p', 'li', 't-p', undefined, 'BLOQUEO', true],
  [4, 'Tracer LiFePO4 → LiFePO4', 'tracer', 'bat-p', 'li', 't-p', { perfilBateria: 'lifepo4' }, null, false],
  [5, 'XTRA LiFePO4 → AGM', 'xtra', 'bat-p', 'pl100', 't-p', { perfilBateria: 'lifepo4' }, 'AVISO', true],
  [6, 'XTRA Gel → AGM', 'xtra', 'bat-p', 'pl100', 't-p', { perfilBateria: 'gel' }, 'AVISO', true],
  [7, 'XTRA Sealed → AGM', 'xtra', 'bat-p', 'pl100', 't-p', undefined, null, false],
  [8, 'NPB 3 etapas → LiFePO4', 'npb', 'out-p', 'li', 't-p', undefined, 'BLOQUEO', true],
  [9, 'NPB 2 etapas → LiFePO4', 'npb', 'out-p', 'li', 't-p', { curvaCarga: '2-etapas' }, 'OK', false],
];

test.each(casos)('%i. %s', (numero, _nombre, fuente, puertoFuente, bateria, puertoBateria, ajustes, nivel, tienePerfil) => {
  const resultado = validarDiagrama(Object.values(fichas),
    [{ id: 'fuente', modeloId: fichas[fuente].id, ajustes }, { id: 'bateria', modeloId: fichas[bateria].id }],
    [{ id: 'conexion', desde: 'fuente', puertoDesde: puertoFuente, hacia: 'bateria', puertoHacia: puertoBateria }]).get('conexion')!;
  if (nivel) expect(resultado.nivel).toBe(nivel);
  expect(resultado.hallazgos.some(h => h.codigo === 'PERFIL_BATERIA')).toBe(tienePerfil);
  if (numero === 2) expect(resultado.hallazgos.map(h => h.codigo)).toContain('CORRIENTE_CARGA');
  if (numero === 1 || numero === 3) expect(resultado.hallazgos.find(h => h.codigo === 'PERFIL_BATERIA')?.mensaje).toContain('Sealed (fábrica)');
  if (numero === 5) expect(resultado.hallazgos.find(h => h.codigo === 'PERFIL_BATERIA')?.mensaje).toContain('LiFePO4');
});
