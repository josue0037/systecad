import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { agruparPuertos, colorMedio, estadoEquipos, estadoLed, medioCable } from './index';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const xtra = ficha('mppt-40a-voc100-xtra4210n');
const panel = ficha('panel-longi-hi-mo-x10-540w');
const bateria = ficha('bateria-agm-12v-100ah-pl100d12v2');
const hex = ficha('mikrotik-hex-s-rb760igs');
const force = ficha('cambium-epmp-force-130');
const epmp = ficha('cambium-epmp-3000');
const nts = ficha('inversor-onda-pura-450w-nts450');
const npb = ficha('cargador-npb-240-12tb-13-5a');
const port = (model: typeof xtra, id: string) => model.puertos.find(p => p.id === id)!;

test('agrupa puertos por zona y conserva pares y orden', () => {
  expect(agruparPuertos(xtra).energia.map(p => p.id)).toEqual(['pv-p', 'pv-n', 'bat-p', 'bat-n', 'out-p', 'out-n']);
  expect(agruparPuertos(hex).red.map(p => p.id)).toEqual(expect.arrayContaining(['eth1', 'eth5', 'sfp1']));
  expect(agruparPuertos(epmp).rf).toHaveLength(7);
});

test('deduce medio y color de conexiones reales', () => {
  expect(medioCable(port(panel, 'pv-p'), port(xtra, 'pv-p'))).toBe('cd');
  expect(medioCable(port(bateria, 't-p'), port(nts, 'dc-p'))).toBe('cd');
  expect(medioCable(port(hex, 'eth5'), port(force, 'eth0'))).toBe('utp');
  expect(medioCable(port(nts, 'ac'), port(npb, 'ac'))).toBe('ca');
  expect(colorMedio('cd', '+')).toBe('#DC2626');
  expect(colorMedio('cd', '-')).toBe('#111827');
  expect(colorMedio('utp')).toBe('#2563EB');
});

test('traduce todos los colores declarados por las 18 fichas', () => {
  const slugs = readdirSync(dir).filter(name => name.endsWith('.json'));
  expect(slugs).toHaveLength(18);
  for (const nombre of slugs) {
    const model = ficha(nombre.slice(0, -5));
    for (const led of model.frente.leds) for (const color of led.colores) expect(estadoLed(color).color).toMatch(/^#[0-9A-F]{6}$/);
    for (const estado of model.estados) for (const color of Object.values(estado.entonces.led ?? {})) expect(estadoLed(color).color).toMatch(/^#[0-9A-F]{6}$/);
  }
  expect(estadoLed('verde-parpadeo-lento').parpadeo).toBe('lento');
  expect(estadoLed('rojo-parpadeo-rapido').parpadeo).toBe('rapido');
});

test('evalúa LEDs y pantalla al conectar panel y batería al XTRA', () => {
  const dispositivos = [
    { id: 'x', modeloId: xtra.id }, { id: 'p', modeloId: panel.id }, { id: 'b', modeloId: bateria.id },
  ];
  const catalogo = [xtra, panel, bateria];
  expect(estadoEquipos(catalogo, dispositivos, []).get('x')?.leds.pv).toBe('apagado');
  const bateriaConectada = [{ id: 'bat', desde: 'x', puertoDesde: 'bat-p', hacia: 'b', puertoHacia: 't-p' }];
  expect(estadoEquipos(catalogo, dispositivos, bateriaConectada).get('x')?.pantalla).toBe('12.0 V');
  const conexiones = [...bateriaConectada, { id: 'pv', desde: 'p', puertoDesde: 'pv-p', hacia: 'x', puertoHacia: 'pv-p' }];
  expect(estadoEquipos(catalogo, dispositivos, conexiones).get('x')?.leds.pv).toBe('verde-parpadeo-lento');
});
