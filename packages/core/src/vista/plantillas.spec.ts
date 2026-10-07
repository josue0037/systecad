import { readFileSync, readdirSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import { planoVista, rotuloCorto } from './plantillas';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const ficha = (slug: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8')));
const todas = readdirSync(dir).filter(f => f.endsWith('.json')).map(f => ficha(f.replace('.json', '')));
const dentro = (plano: NonNullable<ReturnType<typeof planoVista>>) => plano.puertos.every(p =>
  p.x >= 0 && p.y >= 0 && p.x + p.ancho <= plano.ancho && p.y + p.alto <= plano.alto);

test('el XTRA pone sus seis bornes en la bornera, agrupados PV, BAT y LOAD', () => {
  const plano = planoVista(ficha('mppt-40a-voc100-xtra4210n'))!;
  expect(plano.plantilla).toBe('controlador-mppt');
  const bornes = plano.puertos.filter(p => p.forma === 'borne' && p.y < plano.bornera!.division!);
  expect(bornes.map(p => p.id)).toEqual(['pv-p', 'pv-n', 'bat-p', 'bat-n', 'out-p', 'out-n']);
  expect(plano.grupos.map(g => g.etiqueta)).toEqual(['PV', 'BAT', 'LOAD']);
  expect(bornes.every(p => p.y > plano.carcasa.alto)).toBe(true);
  expect(plano.puertos.find(p => p.id === 'rs485')).toMatchObject({ forma: 'rj45' });
  expect(plano.pantalla).toBeDefined();
  expect(plano.leds.map(l => l.nombre)).toEqual(['PV', 'BATT', 'LOAD']);
  expect(dentro(plano)).toBe(true);
});

test('el hEX S dibuja jack, cinco RJ45 y SFP en fila, con PoE marcado', () => {
  const plano = planoVista(ficha('mikrotik-hex-s-rb760igs'))!;
  expect(plano.plantilla).toBe('router');
  const visibles = [...new Map(plano.puertos.map(p => [`${p.x}`, p])).values()].map(p => p.forma);
  expect(visibles).toEqual(['jack', 'rj45', 'rj45', 'rj45', 'rj45', 'rj45', 'sfp']);
  expect(plano.puertos.find(p => p.id === 'eth1')?.poe).toBe('in');
  expect(plano.puertos.find(p => p.id === 'eth5')?.poe).toBe('out');
  const pos = plano.puertos.find(p => p.id === 'dc-p')!, neg = plano.puertos.find(p => p.id === 'dc-n')!;
  expect(pos.x).toBe(neg.x);
  expect(pos.ancla).not.toEqual(neg.ancla);
  expect(plano.botones.map(b => b.etiqueta)).toEqual(['Reset', 'Mode']);
  expect(dentro(plano)).toBe(true);
});

test('cada puerto de cada ficha con plantilla tiene ancla única dentro del dibujo', () => {
  const conPlantilla = todas.filter(f => planoVista(f));
  expect(conPlantilla.map(f => f.vista).sort()).toEqual(['controlador-mppt', 'controlador-mppt', 'router', 'router', 'router']);
  for (const f of conPlantilla) {
    const plano = planoVista(f)!;
    expect(plano.puertos.map(p => p.id).sort()).toEqual(f.puertos.map(p => p.id).sort());
    expect(new Set(plano.puertos.map(p => `${p.ancla.x},${p.ancla.y}`)).size).toBe(f.puertos.length);
    expect(dentro(plano)).toBe(true);
  }
});

test('las familias sin plantilla devuelven null', () => {
  expect(planoVista(ficha('bateria-agm-12v-100ah-pl100d12v2'))).toBeNull();
});

test('rotuloCorto quita paréntesis, polaridad y recorta', () => {
  expect(rotuloCorto('PV +')).toBe('PV');
  expect(rotuloCorto('LOAD −')).toBe('LOAD');
  expect(rotuloCorto('Carga (verde)')).toBe('Carga');
  expect(rotuloCorto('Reset (RouterBOOT): soltar')).toBe('Reset');
  expect(rotuloCorto('Contacto seco LOAD', 7)).toBe('Contac…');
});
