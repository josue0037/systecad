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
  'inversor-ipower-280w-ip35011', 'inversor-contactos-12v-300w', 'eliminador-cd-generico',
  'eliminador-tl-wr840n-9v-0-6a', 'ubiquiti-litebeam-m5-23',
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

const conEliminador = (voltaje: string) => {
  const equipos = [e('red', 'linea-cfe'), e('fuente', 'eliminador-cd-generico', { voltaje, corriente: '2' }),
    e('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [c('ca', 'red', 'ac-out-1', 'fuente', 'ac-in'),
    c('p', 'fuente', 'dc-p', 'hex', 'dc-p'), c('n', 'fuente', 'dc-n', 'hex', 'dc-n')];
  return { equipos, cables };
};
/** Sitio solar real: la batería alimenta un inversor y de sus contactos sale la CA para el eliminador. */
const solarConEliminador = (slugEliminador: string, slugEquipo: string) => {
  const equipos = [...solar.equipos, e('inv', 'inversor-contactos-12v-300w'), e('fuente', slugEliminador), e('equipo', slugEquipo)];
  const cables = [...solar.cables, ...desdeBateria('inv', 'dc'), c('ca', 'inv', 'ac-out-1', 'fuente', 'ac-in'),
    c('p', 'fuente', 'dc-p', 'equipo', 'dc-p'), c('n', 'fuente', 'dc-n', 'equipo', 'dc-n')];
  return probar(equipos, cables);
};

test('2. eliminador de 12 V → hEX S enciende con aviso de margen', () => {
  const { equipos, cables } = conEliminador('12');
  const actual = probar(equipos, cables);
  expect(actual.magnitudes.get('hex')?.voltajeEntrada).toBe(12);
  expect(actual.estados.get('hex')?.alarmas.some(a => /margen|24 V/i.test(a.mensaje))).toBe(true);
});
test('3. sistema solar → inversor → eliminador original → hEX S enciende a 24 V sin aviso de margen', () => {
  const actual = solarConEliminador('eliminador-hex-s-24v-1-2a', 'mikrotik-hex-s-rb760igs');
  expect(actual.magnitudes.get('equipo')?.voltajeEntrada).toBe(24);
  expect(actual.estados.get('equipo')?.alarmas.some(a => /margen/i.test(a.mensaje))).toBe(false);
  expect([...actual.resultados.values()].every(r => r.nivel !== 'BLOQUEO')).toBe(true);
});
test('4. bornes de batería directo al jack del TL-WR840N: bloqueado, va con su eliminador', () => {
  const actual = probar([e('bat', 'bateria-agm-12v-100ah-pl100d12v2'), e('tp', 'router-wisp-tl-wr840n')],
    [c('p', 'bat', 't-p', 'tp', 'dc-p'), c('n', 'bat', 't-n', 'tp', 'dc-n')]);
  expect(actual.resultados.get('p')?.hallazgos.some(h => h.codigo === 'JACK_SOLO_PLUG')).toBe(true);
});
test('5. sistema solar → inversor → eliminador de 9 V → TL-WR840N encendido', () => {
  const actual = solarConEliminador('eliminador-tl-wr840n-9v-0-6a', 'router-wisp-tl-wr840n');
  expect(actual.magnitudes.get('equipo')?.voltajeEntrada).toBe(9);
  expect([...actual.resultados.values()].every(r => r.nivel !== 'BLOQUEO')).toBe(true);
});
test('6. CFE → fuente Cambium 56 → ePMP 3000 encendido', () => {
  const actual = probar([e('red', 'linea-cfe'), e('fuente', 'inyector-cambium-epmp3000-56v'), e('radio', 'cambium-epmp-3000')],
    [c('ca', 'red', 'ac-out-1', 'fuente', 'ac-in'), c('poe', 'fuente', 'poe-out', 'radio', 'eth0')]);
  expect(actual.magnitudes.get('radio')?.poeEntradaV).toBe(56);
  expect(actual.resultados.get('poe')?.nivel).not.toBe('BLOQUEO');
});
test('7. hEX S a 12 V → ether5 → ePMP 3000 apagado con aviso', () => {
  const { equipos, cables } = conEliminador('12');
  const actual = probar([...equipos, e('radio', 'cambium-epmp-3000')], [...cables, c('poe', 'hex', 'eth5', 'radio', 'eth0')]);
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
test('10. hEX S con su eliminador de 24 V pasa esos 24 V por ether5 y enciende un LiteBeam M5', () => {
  const equipos = [e('red', 'linea-cfe'), e('fuente', 'eliminador-hex-s-24v-1-2a'),
    e('hex', 'mikrotik-hex-s-rb760igs'), e('radio', 'ubiquiti-litebeam-m5-23')];
  const cables = [c('ca', 'red', 'ac-out-1', 'fuente', 'ac-in'), c('p', 'fuente', 'dc-p', 'hex', 'dc-p'),
    c('n', 'fuente', 'dc-n', 'hex', 'dc-n'), c('poe', 'hex', 'eth5', 'radio', 'eth0')];
  const actual = probar(equipos, cables);
  expect(actual.magnitudes.get('radio')?.poeEntradaV).toBe(24);
  expect(actual.resultados.get('poe')?.nivel).not.toBe('BLOQUEO');
  // encendido, el hEX prende el LED de enlace del puerto con cable
  expect(actual.estados.get('hex')?.enlaces).toEqual(['eth5']);
  // sin el eliminador conectado no hay enlace que mostrar
  expect(probar(equipos, [cables[3]]).estados.get('hex')?.enlaces).toBeUndefined();
});
