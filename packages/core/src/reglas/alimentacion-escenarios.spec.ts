import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama } from './magnitudes';
import { validarDiagrama } from './motor';
import { estadoEquipos } from '../vista';
import { BATERIA_SOLAR, cadenaSolar, SLUGS_CADENA_SOLAR } from '../__fixtures__/cadena-solar';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ids = [
  'linea-cfe', 'linea-cd-bateria-solar', 'regleta-6-tomas', 'bloque-distribucion-cd-6',
  'eliminador-hex-s-24v-1-2a', 'inyector-cambium-epmp3000-56v',
  'convertidor-cd-12-9', 'mikrotik-hex-s-rb760igs', 'router-wisp-tl-wr840n',
  'cambium-epmp-3000', 'bateria-agm-12v-100ah-pl100d12v2',
  'inversor-ipower-280w-ip35011', 'convertidor-cd-12-24',
  'panel-longi-hi-mo-x10-540w', 'mppt-40a-voc100-xtra4210n',
];
const fichas = ids.map(id => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${id}.json`), 'utf8'))));
const e = (id: string, modeloId: string, ajustes?: Record<string, string>): DispositivoDiagrama => ({ id, modeloId, ajustes });
const c = (id: string, desde: string, puertoDesde: string, hacia: string, puertoHacia: string): ConexionDiagrama =>
  ({ id, desde, puertoDesde, hacia, puertoHacia });
const probar = (equipos: DispositivoDiagrama[], cables: ConexionDiagrama[]) => ({
  magnitudes: calcularMagnitudes(fichas, equipos, cables),
  resultados: validarDiagrama(fichas, equipos, cables, {}),
  estados: estadoEquipos(fichas, equipos, cables),
});

test('1. CFE 127 → regleta → eliminador → hEX S encendido', () => {
  const equipos = [e('red', 'linea-cfe'), e('toma', 'regleta-6-tomas'),
    e('fuente', 'eliminador-hex-s-24v-1-2a'), e('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [c('1', 'red', 'ac-out-1', 'toma', 'ac-in'), c('2', 'toma', 'ac-out-1', 'fuente', 'ac-in'),
    c('3', 'fuente', 'dc-p', 'hex', 'dc-p'), c('4', 'fuente', 'dc-n', 'hex', 'dc-n')];
  const actual = probar(equipos, cables);
  expect(actual.magnitudes.get('hex')?.voltajeEntrada).toBe(24);
  expect([...actual.resultados.values()].every(r => r.nivel !== 'BLOQUEO')).toBe(true);
});

const solar = cadenaSolar();
const desdeBateria = (hacia: string, entrada: string) => [
  c(`${hacia}+`, BATERIA_SOLAR, 't-p', hacia, `${entrada}-p`), c(`${hacia}-`, BATERIA_SOLAR, 't-n', hacia, `${entrada}-n`)];

test('2. sistema solar 12 V → bloque → hEX S enciende con aviso de margen', () => {
  const equipos = [...solar.equipos, e('bloque', 'bloque-distribucion-cd-6'), e('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [...solar.cables, ...desdeBateria('bloque', 'in'),
    c('o+', 'bloque', 'out-1-p', 'hex', 'dc-p'), c('o-', 'bloque', 'out-1-n', 'hex', 'dc-n')];
  const actual = probar(equipos, cables);
  expect(actual.magnitudes.get('hex')?.voltajeEntrada).toBe(12);
  expect(actual.estados.get('hex')?.alarmas.some(a => /margen|24 V/i.test(a.mensaje))).toBe(true);
});
test('3. sistema solar 12 V → elevador a 24 V → hEX S enciende sin aviso de margen', () => {
  const equipos = [...solar.equipos, e('elevador', 'convertidor-cd-12-24'), e('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [...solar.cables, ...desdeBateria('elevador', 'in'),
    c('o+', 'elevador', 'out-p', 'hex', 'dc-p'), c('o-', 'elevador', 'out-n', 'hex', 'dc-n')];
  const actual = probar(equipos, cables);
  expect(actual.magnitudes.get('hex')?.voltajeEntrada).toBe(24);
  expect(actual.estados.get('hex')?.alarmas.some(a => /margen/i.test(a.mensaje))).toBe(false);
});
test('4. batería 12 → TL-WR840N directo bloquea sobrevoltaje', () => {
  const actual = probar([e('bat', 'bateria-agm-12v-100ah-pl100d12v2'), e('tp', 'router-wisp-tl-wr840n')],
    [c('p', 'bat', 't-p', 'tp', 'dc-p'), c('n', 'bat', 't-n', 'tp', 'dc-n')]);
  expect(actual.resultados.get('p')?.hallazgos.some(h => h.codigo === 'VOLTAJE')).toBe(true);
});
test('5. sistema solar 12 V → reductor 12→9 → TL-WR840N encendido', () => {
  const equipos = [...solar.equipos, e('reductor', 'convertidor-cd-12-9'), e('tp', 'router-wisp-tl-wr840n')];
  const cables = [...solar.cables, ...desdeBateria('reductor', 'in'),
    c('o+', 'reductor', 'out-p', 'tp', 'dc-p'), c('o-', 'reductor', 'out-n', 'tp', 'dc-n')];
  const actual = probar(equipos, cables);
  expect(actual.magnitudes.get('tp')?.voltajeEntrada).toBe(9);
  expect([...actual.resultados.values()].every(r => r.nivel !== 'BLOQUEO')).toBe(true);
});
test('6. CFE → fuente Cambium 56 → ePMP 3000 encendido', () => {
  const actual = probar([e('red', 'linea-cfe'), e('fuente', 'inyector-cambium-epmp3000-56v'), e('radio', 'cambium-epmp-3000')],
    [c('ca', 'red', 'ac-out-1', 'fuente', 'ac-in'), c('poe', 'fuente', 'poe-out', 'radio', 'eth0')]);
  expect(actual.magnitudes.get('radio')?.poeEntradaV).toBe(56);
  expect(actual.resultados.get('poe')?.nivel).not.toBe('BLOQUEO');
});
test('7. hEX S 12 V → ether5 → ePMP 3000 apagado con aviso', () => {
  const actual = probar([...solar.equipos, e('hex', 'mikrotik-hex-s-rb760igs'), e('radio', 'cambium-epmp-3000')],
    [...solar.cables, ...desdeBateria('hex', 'dc'), c('poe', 'hex', 'eth5', 'radio', 'eth0')]);
  expect(actual.magnitudes.get('radio')?.poeEntradaV).toBe(12);
  expect(actual.resultados.get('poe')?.hallazgos.some(h => h.codigo === 'POE_INSUFICIENTE')).toBe(true);
});
test('8. solo dc-p conectado: apagado y circuito incompleto', () => {
  const actual = probar([e('bat', 'bateria-agm-12v-100ah-pl100d12v2'), e('hex', 'mikrotik-hex-s-rb760igs')],
    [c('p', 'bat', 't-p', 'hex', 'dc-p')]);
  expect(actual.magnitudes.get('hex')?.voltajeEntrada).toBeUndefined();
  expect(actual.estados.get('hex')?.alarmas.some(a => a.mensaje.includes('Circuito incompleto'))).toBe(true);
});
test('9. inversor → línea CFE bloquea unión de fuentes CA', () => {
  const actual = probar([e('red', 'linea-cfe'), e('inv', 'inversor-ipower-280w-ip35011')],
    [c('x', 'inv', 'ac', 'red', 'ac-out-1')]);
  expect(actual.resultados.get('x')?.nivel).toBe('BLOQUEO');
});
