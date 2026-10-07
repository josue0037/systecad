import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { planoVista, rotuloCorto } from './plantillas';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const todas = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => ficha(f.replace('.json', '')));
const dentro = (plano: NonNullable<ReturnType<typeof planoVista>>) => plano.puertos.every(p =>
  p.x >= 0 && p.y >= 0 && p.x + p.ancho <= plano.ancho && p.y + p.alto <= plano.alto &&
  p.ancla.x >= 0 && p.ancla.x <= plano.ancho && p.ancla.y >= 0 && p.ancla.y <= plano.alto);

test('las 18 fichas tienen plano con todos sus puertos, anclas únicas y foto declarada', () => {
  expect(todas).toHaveLength(18);
  for (const f of todas) {
    const plano = planoVista(f);
    expect(plano).not.toBeNull();
    expect(f.frente.disposicion?.foto).toMatch(/^.+\.png$/);
    expect(plano!.ancho).toBeGreaterThanOrEqual(200);
    expect(plano!.ancho).toBeLessThanOrEqual(520);
    expect(plano!.puertos.map(p => p.id).sort()).toEqual(f.puertos.map(p => p.id).sort());
    expect(new Set(plano!.puertos.map(p => `${p.ancla.x},${p.ancla.y}`)).size).toBe(f.puertos.length);
    expect(dentro(plano!)).toBe(true);
    for (const cara of f.frente.disposicion!.caras) {
      const orden = plano!.puertos.filter(p => p.cara === cara.id).sort((a, b) =>
        cara.id === 'izq' || cara.id === 'der' ? a.y - b.y : a.x - b.x).map(p => p.id);
      expect(orden).toEqual(cara.puertos.flatMap(grupo => grupo.split('|')));
    }
  }
});

test('hEX S: Power, SFP y Ethernet 1–5 en orden; PoE 1 y 5 marcados', () => {
  const plano = planoVista(ficha('mikrotik-hex-s-rb760igs'))!;
  expect(plano.puertos.filter(p => p.cara === 'frente').map(p => p.id))
    .toEqual(['dc-p', 'dc-n', 'sfp1', 'eth1', 'eth2', 'eth3', 'eth4', 'eth5']);
  expect(plano.puertos.find(p => p.id === 'eth1')?.poe).toBe('in');
  expect(plano.puertos.find(p => p.id === 'eth5')?.poe).toBe('out');
  expect(plano.puertos.find(p => p.id === 'usb')).toMatchObject({ cara: 'der', forma: 'usb' });
  expect(plano.botones.map(b => b.etiqueta)).toEqual(['Reset', 'Mode']);
  expect(plano.botones[1].y - plano.botones[0].y).toBeGreaterThanOrEqual(30);
  expect(plano.puertos.find(p => p.id === 'dc-p')?.ancla).not.toEqual(plano.puertos.find(p => p.id === 'dc-n')?.ancla);
});

test('XTRA: cinco botones y LEDs a la izquierda del LCD', () => {
  const plano = planoVista(ficha('mppt-40a-voc100-xtra4210n'))!;
  expect(plano.botones.map(b => b.etiqueta)).toEqual(['PV/+', 'BATT/→', 'LOAD/−', 'SET', 'ESC']);
  expect(plano.leds.map(l => l.nombre)).toEqual(['PV', 'BATT', 'LOAD']);
  expect(plano.leds.every(l => l.x < plano.pantalla!.x)).toBe(true);
  expect(plano.leds[0].y).toBeLessThan(plano.leds[1].y);
  expect(plano.grupos.map(g => g.etiqueta)).toEqual(['PV', 'BAT', 'LOAD']);
});

test('sin disposición explícita se usa el orden de la ficha', () => {
  const f = ficha('bateria-agm-12v-100ah-pl100d12v2');
  const plano = planoVista({ ...f, frente: { ...f.frente, disposicion: undefined } })!;
  expect(plano.puertos.map(p => p.id)).toEqual(f.puertos.map(p => p.id));
});

test('familia sin plantilla retorna null y rótulos se abrevian', () => {
  const f = ficha('bateria-agm-12v-100ah-pl100d12v2');
  expect(planoVista({ ...f, vista: 'olt' })).toBeNull();
  expect(rotuloCorto('PV +')).toBe('PV');
  expect(rotuloCorto('Contacto seco LOAD', 7)).toBe('Contac…');
});
