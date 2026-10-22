import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { estadoEquipos } from '../vista';
import { validarDiagrama } from './motor';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const catalogo = [
  'olt-deltastream-1p-ds-p7001-01', 'odf-deslizable-1u-24', 'splitter-plc-1x2-50-50-fusion',
  'cierre-24f-8scapc-splitter-1x8', 'onu-xpon-ac1200-xc220g3', 'sfp-bidi-1g-3km', 'mikrotik-hex-s-rb760igs',
  'eliminador-cd-generico', 'linea-cfe', 'modulo-gpon-c-plus-dspmac',
].map(ficha);
const equipo = (id: string, modeloId: string, ajustes?: Record<string, string>) => ({ id, modeloId, ajustes });
const cable = (id: string, desde: string, puertoDesde: string, hacia: string, puertoHacia: string) =>
  ({ id, desde, puertoDesde, hacia, puertoHacia });
const codigos = (r: ReturnType<typeof validarDiagrama>, id: string) => r.get(id)?.hallazgos.map(h => h.codigo) ?? [];

test('las 13 fichas de fibra se leen con el esquema', () => {
  for (const slug of ['olt-deltastream-4p-ds-p7001-04', 'olt-deltastream-1p-ds-p7001-01', 'onu-xpon-ac1200-xc220g3',
    'onu-gpon-n300-xn020g3', 'modulo-gpon-c-plus-dspmac', 'sfp-plus-bidi-10g-1270-1330', 'sfp-bidi-1g-3km',
    'sfp-bidi-1g-5km', 'splitter-plc-1x8-sc-apc', 'splitter-plc-1x2-50-50-fusion', 'splitter-fbt-1x2-5-95-fusion',
    'cierre-24f-16scapc-splitter-1x16', 'cierre-24f-8scapc-splitter-1x8']) expect(ficha(slug).rol).toBe('fibra');
});

test('OLT → módulo GPON → ODF → splitter de fusión → cierre → ONU: pasa, y avisa los empalmes con pigtail', () => {
  const equipos = [equipo('olt', 'olt-deltastream-1p-ds-p7001-01'), equipo('gpon', 'modulo-gpon-c-plus-dspmac'), equipo('odf', 'odf-deslizable-1u-24'),
    equipo('spl', 'splitter-plc-1x2-50-50-fusion'), equipo('fat', 'cierre-24f-8scapc-splitter-1x8'),
    equipo('onu', 'onu-xpon-ac1200-xc220g3')];
  const cables = [cable('m', 'olt', 'pon1', 'gpon', 'sfp'), cable('a', 'gpon', 'fibra', 'odf', 'p1'), cable('b', 'odf', 'p2', 'spl', 'entrada'),
    cable('c', 'spl', 'out1', 'fat', 't1'), cable('d', 'fat', 'd1', 'onu', 'pon')];
  const r = validarDiagrama(catalogo, equipos, cables, {});
  expect(r.get('m')?.nivel ?? 'OK').toBe('OK');
  // El jumper SC/UPC–SC/APC entre el módulo de la OLT y el ODF es normal en campo.
  expect(r.get('a')?.nivel ?? 'OK').toBe('OK');
  expect(codigos(r, 'b')).toEqual(['EMPALME_PIGTAIL']);
  expect(r.get('b')?.nivel).toBe('AVISO');
  expect(r.get('c')?.nivel ?? 'OK').toBe('OK');
  expect(r.get('d')?.nivel ?? 'OK').toBe('OK');
});

test('una fibra de fusión no se conecta a un puerto de cobre', () => {
  const equipos = [equipo('spl', 'splitter-plc-1x2-50-50-fusion'), equipo('onu', 'onu-xpon-ac1200-xc220g3')];
  const r = validarDiagrama(catalogo, equipos, [cable('x', 'spl', 'out1', 'onu', 'lan1')], {});
  expect(r.get('x')?.nivel).toBe('BLOQUEO');
});

test('un SFP BiDi entra en el puerto SFP del hEX S y su LC enlaza con la pareja', () => {
  const equipos = [equipo('hex', 'mikrotik-hex-s-rb760igs'), equipo('m1', 'sfp-bidi-1g-3km'), equipo('m2', 'sfp-bidi-1g-3km')];
  const r = validarDiagrama(catalogo, equipos, [cable('s', 'hex', 'sfp1', 'm1', 'sfp'), cable('f', 'm1', 'fibra', 'm2', 'fibra')], {});
  expect(r.get('s')?.nivel ?? 'OK').toBe('OK');
  expect(r.get('f')?.nivel ?? 'OK').toBe('OK');
});

test('la ONU enciende con un eliminador de 12 V y avisa sin corriente', () => {
  const equipos = [equipo('cfe', 'linea-cfe'), equipo('eli', 'eliminador-cd-generico', { voltaje: '12' }),
    equipo('onu', 'onu-xpon-ac1200-xc220g3')];
  const conCorriente = estadoEquipos(catalogo, equipos, [cable('ca', 'cfe', 'ac-out-1', 'eli', 'ac-in'),
    cable('dc', 'eli', 'dc-p', 'onu', 'dc-p'), cable('dn', 'eli', 'dc-n', 'onu', 'dc-n')]);
  expect(conCorriente.get('onu')?.leds.pwr).toBe('verde');
  expect(estadoEquipos(catalogo, equipos, []).get('onu')?.leds.pwr).toBe('apagado');
});

test('la OLT de 1 puerto trae la jaula PON vacía: sin módulo no entra una fibra', () => {
  const r = validarDiagrama(catalogo, [equipo('olt', 'olt-deltastream-1p-ds-p7001-01'), equipo('odf', 'odf-deslizable-1u-24')],
    [cable('x', 'olt', 'pon1', 'odf', 'p1')], {});
  expect(r.get('x')?.nivel).toBe('BLOQUEO');
});

test('la OLT de 1 puerto avisa si no tiene ni eliminador ni PoE+', () => {
  const alarmas = estadoEquipos(catalogo, [equipo('olt', 'olt-deltastream-1p-ds-p7001-01')], []).get('olt')?.alarmas ?? [];
  expect(alarmas.map(a => a.mensaje).join(' ')).toContain('no tiene corriente');
});
