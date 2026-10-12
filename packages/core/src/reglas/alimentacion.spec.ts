import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { validarDiagrama } from './motor';
import { calcularMagnitudes } from './magnitudes';
import { resolverEnergia } from './energia';
import { estadoTopologia } from '../vista';
import type { ConexionDiagrama, DispositivoDiagrama } from './magnitudes';
import { BATERIA_SOLAR, cadenaSolar, SLUGS_CADENA_SOLAR } from '../__fixtures__/cadena-solar';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const catalogo = [
  'linea-cfe', 'linea-cd-bateria-solar', 'contacto-doble', 'regleta-6-tomas',
  'eliminador-cd-generico', 'eliminador-hex-s-24v-1-2a', 'inyector-cambium-epmp3000-56v',
  'inyector-litebeam-m5-24v-0-2a', 'convertidor-cd-12-24', 'router-wisp-tl-wr840n',
  'mikrotik-hex-s-rb760igs', 'ubiquiti-litebeam-m5-23', 'cambium-epmp-3000',
  'inversor-ipower-280w-ip35011', ...SLUGS_CADENA_SOLAR,
].map(ficha);
const equipo = (id: string, modeloId: string, ajustes?: Record<string, string>): DispositivoDiagrama => ({ id, modeloId, ajustes });
const cable = (id: string, desde: string, puertoDesde: string, hacia: string, puertoHacia: string): ConexionDiagrama =>
  ({ id, desde, puertoDesde, hacia, puertoHacia });
const evaluar = (equipos: DispositivoDiagrama[], cables: ConexionDiagrama[]) => ({
  validaciones: validarDiagrama(catalogo, equipos, cables, {}),
  magnitudes: calcularMagnitudes(catalogo, equipos, cables),
});

test('CFE 127 → regleta → eliminador 24 → hEX S', () => {
  const equipos = [equipo('red', 'linea-cfe'), equipo('toma', 'regleta-6-tomas'),
    equipo('fuente', 'eliminador-hex-s-24v-1-2a'), equipo('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [cable('a', 'red', 'ac-out-1', 'toma', 'ac-in'),
    cable('b', 'toma', 'ac-out-1', 'fuente', 'ac-in'),
    cable('c', 'fuente', 'dc-p', 'hex', 'dc-p'), cable('d', 'fuente', 'dc-n', 'hex', 'dc-n')];
  const { validaciones, magnitudes } = evaluar(equipos, cables);
  expect([...validaciones.values()].every(r => r.nivel !== 'BLOQUEO')).toBe(true);
  expect(magnitudes.get('toma')?.voltajeCA).toBe(127);
  expect(magnitudes.get('fuente')?.voltajeCA).toBe(127);
  expect(magnitudes.get('hex')?.voltajeEntrada).toBe(24);
  expect(resolverEnergia(catalogo, equipos, cables).senalSalida('fuente', 'dc-p')).toMatchObject({ tipo: 'CD', voltaje: 24, origen: 'CFE' });
});

test('CFE 220 no alimenta un contacto de 127 V', () => {
  const { magnitudes, validaciones } = evaluar([equipo('red', 'linea-cfe', { voltaje: '220' }), equipo('toma', 'contacto-doble')],
    [cable('a', 'red', 'ac-out-1', 'toma', 'ac-in')]);
  expect(validaciones.get('a')?.nivel).toBe('BLOQUEO');
  expect(magnitudes.get('toma')?.voltajeCA).toBeUndefined();
});

test('CFE 220 alimenta un eliminador que admite 220 V', () => {
  const { magnitudes, validaciones } = evaluar([equipo('red', 'linea-cfe', { voltaje: '220' }),
    equipo('fuente', 'eliminador-hex-s-24v-1-2a')],
  [cable('a', 'red', 'ac-out-1', 'fuente', 'ac-in')]);
  expect(validaciones.get('a')?.nivel).toBe('OK');
  expect(magnitudes.get('fuente')?.voltajeCA).toBe(220);
});

test('sin entrada CA el eliminador y el equipo quedan apagados', () => {
  const { magnitudes } = evaluar([equipo('fuente', 'eliminador-hex-s-24v-1-2a'), equipo('hex', 'mikrotik-hex-s-rb760igs')],
    [cable('p', 'fuente', 'dc-p', 'hex', 'dc-p'), cable('n', 'fuente', 'dc-n', 'hex', 'dc-n')]);
  expect(magnitudes.get('hex')?.voltajeEntrada).toBeUndefined();
});

const solar = cadenaSolar();
const lineaSolar = [cable('l+', BATERIA_SOLAR, 't-p', 'cd', 'in-p'), cable('l-', BATERIA_SOLAR, 't-n', 'cd', 'in-n')];

test('sistema solar → línea CD 12 → convertidor 24 → hEX S exige par completo', () => {
  const equipos = [...solar.equipos, equipo('cd', 'linea-cd-bateria-solar'), equipo('conv', 'convertidor-cd-12-24'),
    equipo('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [...solar.cables, ...lineaSolar,
    cable('i+', 'cd', 'out-1-p', 'conv', 'in-p'), cable('i-', 'cd', 'out-1-n', 'conv', 'in-n'),
    cable('o+', 'conv', 'out-p', 'hex', 'dc-p'), cable('o-', 'conv', 'out-n', 'hex', 'dc-n')];
  expect(evaluar(equipos, cables).magnitudes.get('hex')?.voltajeEntrada).toBe(24);
  expect(evaluar(equipos, cables.filter(c => c.id !== 'i-')).magnitudes.get('hex')?.voltajeEntrada).toBeUndefined();
});

test('9 V en TL-WR840N es válido; 24 V bloquea', () => {
  const equipos = [equipo('red', 'linea-cfe'), equipo('fuente', 'eliminador-cd-generico',
    { voltaje: '9', corriente: '0.6', medida: '5.5×2.1 mm' }), equipo('router', 'router-wisp-tl-wr840n')];
  const cables = [cable('ac', 'red', 'ac-out-1', 'fuente', 'ac-in'),
    cable('p', 'fuente', 'dc-p', 'router', 'dc-p'), cable('n', 'fuente', 'dc-n', 'router', 'dc-n')];
  expect(evaluar(equipos, cables).validaciones.get('p')?.nivel).not.toBe('BLOQUEO');
  equipos[1] = equipo('fuente', 'eliminador-cd-generico', { voltaje: '24', corriente: '0.6' });
  expect(evaluar(equipos, cables).validaciones.get('p')?.hallazgos.some(h => h.codigo === 'VOLTAJE')).toBe(true);
});

test('inyector alimentado por CA entrega 56 V al ePMP 3000', () => {
  const equipos = [equipo('red', 'linea-cfe'), equipo('iny', 'inyector-cambium-epmp3000-56v'),
    equipo('radio', 'cambium-epmp-3000')];
  const cables = [cable('ac', 'red', 'ac-out-1', 'iny', 'ac-in'), cable('poe', 'iny', 'poe-out', 'radio', 'eth0')];
  const { magnitudes, validaciones } = evaluar(equipos, cables);
  expect(magnitudes.get('radio')?.poeEntradaV).toBe(56);
  expect(validaciones.get('poe')?.nivel).not.toBe('BLOQUEO');
});

test('PoE pasivo 56 V bloquea LiteBeam M5 de 24 V', () => {
  const equipos = [equipo('red', 'linea-cfe'), equipo('iny', 'inyector-cambium-epmp3000-56v'),
    equipo('radio', 'ubiquiti-litebeam-m5-23')];
  const cables = [cable('ac', 'red', 'ac-out-1', 'iny', 'ac-in'), cable('poe', 'iny', 'poe-out', 'radio', 'eth0')];
  expect(evaluar(equipos, cables).validaciones.get('poe')?.nivel).toBe('BLOQUEO');
});

test('red CA no entra directamente a CD ni se une a salida del inversor', () => {
  const equipos = [equipo('red', 'linea-cfe'), equipo('hex', 'mikrotik-hex-s-rb760igs'),
    equipo('inv', 'inversor-ipower-280w-ip35011')];
  expect(evaluar(equipos, [cable('x', 'red', 'ac-out-1', 'hex', 'dc-p')]).validaciones.get('x')?.nivel).toBe('BLOQUEO');
  expect(evaluar(equipos, [cable('x', 'red', 'ac-out-1', 'inv', 'ac')]).validaciones.get('x')?.nivel).toBe('BLOQUEO');
});

test('polos CD cruzados bloquean y salida no excede corriente de carga', () => {
  const equipos = [equipo('cd', 'linea-cd-bateria-solar'), equipo('hex', 'mikrotik-hex-s-rb760igs')];
  expect(evaluar(equipos, [cable('x', 'cd', 'out-1-p', 'hex', 'dc-n')]).validaciones.get('x')?.nivel).toBe('BLOQUEO');
  const limitados = [equipo('red', 'linea-cfe'), equipo('fuente', 'eliminador-cd-generico',
    { voltaje: '24', corriente: '0.2' }), equipo('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [cable('ac', 'red', 'ac-out-1', 'fuente', 'ac-in'), cable('p', 'fuente', 'dc-p', 'hex', 'dc-p'),
    cable('n', 'fuente', 'dc-n', 'hex', 'dc-n')];
  expect(evaluar(limitados, cables).validaciones.get('p')?.hallazgos.some(h => h.codigo === 'CORRIENTE_FUENTE')).toBe(true);
});

test('subvoltaje deja apagado al equipo y produce aviso comprensible', () => {
  const equipos = [equipo('red', 'linea-cfe'), equipo('fuente', 'eliminador-cd-generico',
    { voltaje: '9', corriente: '3' }), equipo('hex', 'mikrotik-hex-s-rb760igs')];
  const cables = [cable('ac', 'red', 'ac-out-1', 'fuente', 'ac-in'),
    cable('p', 'fuente', 'dc-p', 'hex', 'dc-p'), cable('n', 'fuente', 'dc-n', 'hex', 'dc-n')];
  const actual = evaluar(equipos, cables);
  expect(actual.validaciones.get('p')?.hallazgos.some(h => h.codigo === 'SUBVOLTAJE')).toBe(true);
  expect(actual.magnitudes.get('hex')?.voltajeEntrada).toBeUndefined();
  expect(estadoTopologia(catalogo, equipos, cables).apagados).toContain('hex');
});

test('red CFE y línea solar no se unen por cable directo', () => {
  const actual = evaluar([equipo('red', 'linea-cfe'), equipo('cd', 'linea-cd-bateria-solar')],
    [cable('x', 'red', 'ac-out-1', 'cd', 'out-1-p')]);
  expect(actual.validaciones.get('x')?.hallazgos.some(h => h.codigo === 'FUENTES_DIRECTAS')).toBe(true);
  expect(resolverEnergia(catalogo, [...solar.equipos, equipo('cd', 'linea-cd-bateria-solar')], [...solar.cables, ...lineaSolar])
    .senalSalida('cd', 'out-1-p')).toMatchObject({ tipo: 'CD', voltaje: 12, origen: 'solar' });
});
