import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { estadoEquipos } from '../vista';
import { validarDiagrama } from './motor';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const nuevas = ['cambium-epmp-3000l', 'cambium-epmp-force-4600c', 'antena-plato-25dbi-c060900d021a', 'ubiquiti-litebeam-5ac-gen2',
  'ubiquiti-liteap-ac-120', 'ubiquiti-uap-ac-lr', 'mikrotik-hap-lite-rb941-2nd', 'mikrotik-ccr2116-12g-4s',
  'ruijie-rg-eg1510xs-sdwan', 'switch-16p-tl-sg1016d'];
const catalogo = [...nuevas, 'linea-cfe', 'inyector-poe-fuente-generico', 'eliminador-cd-generico'].map(ficha);
const equipo = (id: string, modeloId: string, ajustes?: Record<string, string>) => ({ id, modeloId, ajustes });
const cable = (id: string, desde: string, puertoDesde: string, hacia: string, puertoHacia: string) =>
  ({ id, desde, puertoDesde, hacia, puertoHacia });
/** Línea CFE → inyector genérico al voltaje dado → radio por su eth0. */
const conInyector = (modeloId: string, voltaje: string) => ({
  equipos: [equipo('cfe', 'linea-cfe'), equipo('iny', 'inyector-poe-fuente-generico', { voltaje, corriente: '1' }), equipo('radio', modeloId)],
  cables: [cable('ca', 'cfe', 'ac-out-1', 'iny', 'ac-in'), cable('poe', 'iny', 'poe-out', 'radio', 'eth0')],
});

test('las 10 fichas de radios, antenas y red activa se leen con el esquema', () => {
  expect(nuevas.map(ficha).map(f => f.id)).toEqual(nuevas);
});

test('ePMP 3000L: enciende con 24 V y se bloquea con un PoE de 56 V', () => {
  const ok = conInyector('cambium-epmp-3000l', '24');
  expect(validarDiagrama(catalogo, ok.equipos, ok.cables, {}).get('poe')?.nivel ?? 'OK').toBe('OK');
  const alto = conInyector('cambium-epmp-3000l', '56');
  expect(validarDiagrama(catalogo, alto.equipos, alto.cables, {}).get('poe')?.nivel).toBe('BLOQUEO');
});

test('Force 4600C: un PoE de 24 V no basta y la antena plato se conecta por RP-SMA', () => {
  const bajo = conInyector('cambium-epmp-force-4600c', '24');
  expect(validarDiagrama(catalogo, bajo.equipos, bajo.cables, {}).get('poe')?.hallazgos.map(h => h.codigo)).toContain('SUBVOLTAJE');
  const r = validarDiagrama(catalogo, [equipo('f', 'cambium-epmp-force-4600c'), equipo('p', 'antena-plato-25dbi-c060900d021a')],
    [cable('a', 'f', 'rf0', 'p', 'rf-1'), cable('b', 'f', 'rf1', 'p', 'rf-2')], {});
  expect(r.get('a')?.nivel ?? 'OK').toBe('OK');
  expect(r.get('b')?.nivel ?? 'OK').toBe('OK');
});

test('LiteBeam AC y LiteAP AC encienden con PoE pasivo de 24 V', () => {
  for (const [modelo, color] of [['ubiquiti-litebeam-5ac-gen2', 'encendido'], ['ubiquiti-liteap-ac-120', 'azul']]) {
    const { equipos, cables } = conInyector(modelo, '24');
    expect(estadoEquipos(catalogo, equipos, cables).get('radio')?.leds.pwr).toBe(color);
  }
});

test('hAP lite enciende con 5 V y se bloquea con 12 V', () => {
  const armar = (voltaje: string) => {
    const equipos = [equipo('cfe', 'linea-cfe'), equipo('eli', 'eliminador-cd-generico', { voltaje }), equipo('hap', 'mikrotik-hap-lite-rb941-2nd')];
    const cables = [cable('ca', 'cfe', 'ac-out-1', 'eli', 'ac-in'), cable('dc', 'eli', 'dc-p', 'hap', 'dc-p'),
      cable('dn', 'eli', 'dc-n', 'hap', 'dc-n')];
    return estadoEquipos(catalogo, equipos, cables).get('hap');
  };
  expect(armar('5')?.leds.pwr).toBe('encendido');
  expect(armar('12')?.alarmas.map(a => a.nivel)).toContain('BLOQUEO');
});

test('CCR2116 avisa sin corriente y el switch de 16 prende su LED con CA', () => {
  const sin = estadoEquipos(catalogo, [equipo('ccr', 'mikrotik-ccr2116-12g-4s')], []).get('ccr')?.alarmas ?? [];
  expect(sin.map(a => a.mensaje).join(' ')).toContain('no tiene corriente');
  const con = estadoEquipos(catalogo, [equipo('cfe', 'linea-cfe'), equipo('sw', 'switch-16p-tl-sg1016d')],
    [cable('ca', 'cfe', 'ac-out-1', 'sw', 'ac')]);
  expect(con.get('sw')?.leds.pwr).toBe('verde');
});
