import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema, type FichaModelo } from '../ficha';
import { validarConexion } from './motor';
import type { ContextoPuerto, Nivel } from './tipos';

const carpeta = resolve(__dirname, '../../../db/catalogo/fichas');
const slugs = {
  panel: 'panel-longi-hi-mo-x10-540w',
  xtra: 'mppt-40a-voc100-xtra4210n',
  tracer: 'mppt-80a-voc200-tracer8420an',
  pl100: 'bateria-agm-12v-100ah-pl100d12v2',
  pl120: 'bateria-agm-12v-120ah-pl120d12v2',
  li100: 'bateria-lifepo4-12v-100ah-li10012c',
  ip350: 'inversor-ipower-280w-ip35011',
  nts450: 'inversor-onda-pura-450w-nts450',
  npb240: 'cargador-npb-240-12tb-13-5a',
} as const;
type Clave = keyof typeof slugs;
const fichas = Object.fromEntries(Object.entries(slugs).map(([clave, slug]) =>
  [clave, FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(carpeta, `${slug}.json`), 'utf8')))])) as Record<Clave, FichaModelo>;

function puerto(clave: Clave, id: string, equipoId: string): ContextoPuerto {
  const modelo = fichas[clave];
  const elegido = modelo.puertos.find(item => item.id === id);
  if (!elegido) throw new Error(`${clave}: falta puerto ${id}`);
  return { modelo, puerto: elegido, equipoId };
}

type Caso = [number, string, Clave, string, Clave, string, Nivel, string | null];
const casos: Caso[] = [
  [1, 'panel + → XTRA +', 'panel', 'pv-p', 'xtra', 'pv-p', 'AVISO', 'CONECTOR_ADAPTADOR'],
  [2, 'panel + → Tracer +', 'panel', 'pv-p', 'tracer', 'pv-p', 'AVISO', 'CONECTOR_ADAPTADOR'],
  [3, 'panel − → XTRA +', 'panel', 'pv-n', 'xtra', 'pv-p', 'BLOQUEO', 'POLARIDAD'],
  [4, 'panel + → otro panel −', 'panel', 'pv-p', 'panel', 'pv-n', 'AVISO', 'SERIE'],
  [5, 'panel + → otro panel +', 'panel', 'pv-p', 'panel', 'pv-p', 'BLOQUEO', 'MC4_GENERO'],
  [6, 'panel + → PL100 +', 'panel', 'pv-p', 'pl100', 't-p', 'BLOQUEO', 'FV_A_BATERIA'],
  [7, 'PL100 + → otra PL100 −', 'pl100', 't-p', 'pl100', 't-n', 'AVISO', 'SERIE'],
  [8, 'LI100 + → PL120 −', 'li100', 't-p', 'pl120', 't-n', 'BLOQUEO', 'SERIE_MEZCLA'],
  [9, 'PL100 + → misma PL100 −', 'pl100', 't-p', 'pl100', 't-n', 'BLOQUEO', 'MISMO_EQUIPO'],
  [10, 'PL120 + → otra PL120 +', 'pl120', 't-p', 'pl120', 't-p', 'OK', null],
  [11, 'PL100 + → PL120 +', 'pl100', 't-p', 'pl120', 't-p', 'AVISO', 'MEZCLA_BANCO'],
  [12, 'LI100 + → PL120 +', 'li100', 't-p', 'pl120', 't-p', 'BLOQUEO', 'QUIMICA_BANCO'],
  [13, 'IP350 AC → NTS-450 AC', 'ip350', 'ac', 'nts450', 'ac', 'BLOQUEO', 'SALIDA_CON_SALIDA'],
  [14, 'NTS-450 AC → NPB-240 AC', 'nts450', 'ac', 'npb240', 'ac', 'OK', null],
  [15, 'Tracer BAT+ → IP350 DC+', 'tracer', 'bat-p', 'ip350', 'dc-p', 'BLOQUEO', 'FUENTE_A_INVERSOR'],
  [16, 'NPB-240 OUT+ → NTS-450 DC+', 'npb240', 'out-p', 'nts450', 'dc-p', 'BLOQUEO', 'FUENTE_A_INVERSOR'],
  [17, 'XTRA OUT+ → IP350 DC+', 'xtra', 'out-p', 'ip350', 'dc-p', 'BLOQUEO', 'FUENTE_A_INVERSOR'],
  [18, 'XTRA BAT+ → LI100 +', 'xtra', 'bat-p', 'li100', 't-p', 'AVISO', 'CORRIENTE_CARGA'],
  [19, 'NPB-240 OUT+ → LI100 +', 'npb240', 'out-p', 'li100', 't-p', 'OK', null],
  [20, 'LI100 + → NTS-450 DC+', 'li100', 't-p', 'nts450', 'dc-p', 'AVISO', 'CABLE_INVERSOR'],
  [21, 'PL100 + → IP350 DC−', 'pl100', 't-p', 'ip350', 'dc-n', 'BLOQUEO', 'POLARIDAD'],
  [22, 'Tracer relé → NTS-450 RC', 'tracer', 'rele', 'nts450', 'rc', 'OK', null],
];

describe('nueve fichas reales de energía', () => {
  test('todas validan contra FichaModeloSchema', () => {
    expect(Object.keys(fichas)).toHaveLength(9);
    for (const [clave, ficha] of Object.entries(fichas)) expect(ficha.id).toBe(slugs[clave as Clave]);
  });

  test.each(casos)('%i. %s', (numero, _nombre, modeloA, puertoA, modeloB, puertoB, nivel, codigo) => {
    const a = puerto(modeloA, puertoA, 'equipo-a');
    const b = puerto(modeloB, puertoB, numero === 9 ? 'equipo-a' : 'equipo-b');
    if (numero === 18) a.ajustes = { perfilBateria: 'lifepo4' };
    if (numero === 19) a.ajustes = { curvaCarga: '2-etapas' };
    const resultado = validarConexion(a, b);
    expect(resultado.nivel).toBe(nivel);
    if (codigo) expect(resultado.hallazgos.map(item => item.codigo)).toContain(codigo);
    else expect(resultado.hallazgos).toEqual([]);
    if (numero === 3) expect(resultado.hallazgos.map(item => item.codigo)).toEqual(['CONECTOR_ADAPTADOR', 'POLARIDAD']);
    if (numero === 18) expect(resultado.hallazgos.find(item => item.codigo === 'CORRIENTE_CARGA')?.mensaje).toContain('al menos 2');
    if (numero === 20) expect(resultado.hallazgos.find(item => item.codigo === 'CABLE_INVERSOR')?.sugerencia).toContain('60 A');
  });
});
