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
const cruza = (a: { x: number; y: number; ancho: number; alto: number }, b: { x: number; y: number; ancho: number; alto: number }) =>
  Math.min(a.x + a.ancho, b.x + b.ancho) - Math.max(a.x, b.x) > 0.5 &&
  Math.min(a.y + a.alto, b.y + b.alto) - Math.max(a.y, b.y) > 0.5;

test('ningún rótulo se solapa con otro, un puerto, un LED o un botón en las fichas', () => {
  for (const f of todas) {
    const plano = planoVista(f)!;
    const objetos = [
      ...plano.puertos.filter((p, i, todos) => todos.findIndex(q => q.x === p.x && q.y === p.y) === i)
        .map(p => ({ id: `puerto ${p.id}`, x: p.x, y: p.y, ancho: p.ancho, alto: p.alto })),
      ...plano.leds.map(l => ({ id: `LED ${l.id}`, x: l.x - 5, y: l.y - 5, ancho: 10, alto: 10 })),
      ...plano.botones.map((b, i) => ({ id: `botón ${i}`, x: b.x - 8, y: b.y - 7, ancho: 16, alto: 14 })),
    ];
    for (const [i, r] of plano.rotulos.entries()) {
      expect(r.x).toBeGreaterThanOrEqual(2);
      expect(r.y).toBeGreaterThanOrEqual(2);
      expect(r.x + r.ancho).toBeLessThanOrEqual(plano.ancho - 2);
      expect(r.y + r.alto).toBeLessThanOrEqual(plano.alto - 2);
      for (const otro of [...plano.rotulos.slice(i + 1), ...objetos]) {
        if (cruza(r, otro)) throw new Error(`${f.id}: ${r.id} se solapa con ${otro.id}`);
      }
    }
  }
});

test('ids y botones usan al menos 8 px y grupos PV/BAT/LOAD al menos 9 px', () => {
  for (const f of todas) {
    const plano = planoVista(f)!;
    for (const r of plano.rotulos) {
      if (r.id.startsWith('puerto:') || r.id.startsWith('boton:'))
        expect(r.tamano).toBeGreaterThanOrEqual(8);
      if (r.id.startsWith('grupo:')) expect(r.tamano).toBeGreaterThanOrEqual(9);
      if (r.id.startsWith('led:')) expect(r.tamano).toBeGreaterThanOrEqual(8);
    }
    for (const cara of plano.carasFisicas) expect(cara.tamanoLeyenda).toBeGreaterThanOrEqual(8);
  }
});

test('NPB-240 e inversores mantienen las leyendas de botones dentro de la carcasa', () => {
  for (const id of ['cargador-npb-240-12tb-13-5a', 'inversor-onda-pura-450w-nts450',
    'inversor-ipower-280w-ip35011']) {
    const plano = planoVista(ficha(id))!;
    const fondo = plano.superficies.find(s => s.id === (plano.plantilla === 'cargador' ? 'carcasa-cargador' : 'carcasa-inversor'))!;
    if (plano.plantilla === 'cargador') expect(plano.botones).toHaveLength(4);
    for (const r of plano.rotulos.filter(r => r.id.startsWith('boton:'))) {
      expect(r.y + r.alto).toBeLessThanOrEqual(fondo.y + fondo.alto);
      expect(r.x).toBeGreaterThanOrEqual(fondo.x);
      expect(r.x + r.ancho).toBeLessThanOrEqual(fondo.x + fondo.ancho);
    }
  }
});

test('los rótulos sobre módulos, franjas y marcos mantienen contraste legible', () => {
  const luminancia = (hex: string) => hex.slice(1).match(/.{2}/g)!
    .map(c => parseInt(c, 16) / 255)
    .map(c => c <= 0.04045 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4)
    .reduce((s, c, i) => s + c * [0.2126, 0.7152, 0.0722][i], 0);
  for (const f of todas) {
    const plano = planoVista(f)!;
    for (const r of plano.rotulos) {
      const x = r.x + r.ancho / 2, y = r.y + r.alto / 2;
      const superficies = plano.superficies.filter(s => x >= s.x && x <= s.x + s.ancho && y >= s.y && y <= s.y + s.alto);
      const s = superficies.at(-1);
      if (!s) continue;
      const [claro, oscuro] = [luminancia(r.color), luminancia(s.color)].sort((a, b) => b - a);
      expect((claro + 0.05) / (oscuro + 0.05)).toBeGreaterThanOrEqual(4.5);
    }
  }
  expect(planoVista(ficha('inversor-onda-pura-450w-nts450'))!.superficies.some(s => s.id === 'panel-inversor')).toBe(true);
  expect(planoVista(ficha('inversor-ipower-280w-ip35011'))!.superficies.some(s => s.id === 'panel-inversor')).toBe(true);
  expect(planoVista(ficha('mikrotik-hex-s-rb760igs'))!.superficies.some(s => s.id === 'marco-poe:eth5')).toBe(true);
  expect(planoVista(ficha('mppt-40a-voc100-xtra4210n'))!.superficies.some(s => s.id === 'franja-mppt')).toBe(true);
});


test('los puertos y LED del equipo quedan sobre una carcasa o una cara física unida', () => {
  for (const f of todas) {
    const plano = planoVista(f)!;
    const zonas = [plano.carcasa, ...plano.carasFisicas.map(c => c.caja), ...(plano.bornera ? [
      { x: 26, y: plano.bornera.y, ancho: plano.ancho - 52, alto: plano.bornera.alto },
    ] : [])];
    for (const p of plano.puertos) {
      if (!zonas.some(c => p.x >= c.x && p.y >= c.y && p.x + p.ancho <= c.x + c.ancho && p.y + p.alto <= c.y + c.alto))
        throw new Error(`${f.id}: ${p.id} queda fuera de la carcasa`);
    }
    if (f.id === 'router-wisp-tl-wr840n') expect(plano.leds.every(l => l.y > 150 && l.y < 220)).toBe(true);
  }
});

test('las 80 fichas tienen plano con todos sus puertos y anclas únicas', () => {
  expect(todas).toHaveLength(80);
  for (const f of todas) {
    const plano = planoVista(f);
    expect(plano).not.toBeNull();
    if (f.frente.disposicion) expect(f.frente.disposicion.foto).toMatch(/^.+\.png$/);
    expect(plano!.ancho).toBeGreaterThanOrEqual(200);
    expect(plano!.ancho).toBeLessThanOrEqual(520);
    expect(plano!.puertos.map(p => p.id).sort()).toEqual(f.puertos.map(p => p.id).sort());
    expect(new Set(plano!.puertos.map(p => `${p.ancla.x},${p.ancla.y}`)).size).toBe(f.puertos.length);
    expect(dentro(plano!)).toBe(true);
    for (const cara of f.frente.disposicion?.caras ?? []) {
      const orden = plano!.puertos.filter(p => p.cara === cara.id).sort((a, b) =>
        cara.id === 'izq' || cara.id === 'der' || f.vista === 'controlador-mppt' || f.vista === 'odf' ||
        (f.vista === 'switch' && cara.puertos.length > 12)
          ? (a.y + a.alto / 2) - (b.y + b.alto / 2) || a.x - b.x : a.x - b.x).map(p => p.id);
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
  expect(plano.botones[0].y).toBeGreaterThan(plano.puertos.find(p => p.id === 'usb')!.y);
  expect(plano.botones[1].y).toBeLessThan(plano.puertos.find(p => p.id === 'usb')!.y);
  expect(plano.puertos.find(p => p.id === 'dc-p')?.ancla).not.toEqual(plano.puertos.find(p => p.id === 'dc-n')?.ancla);
});

test('los laterales de hEX S, NTS-450, IP350 y NPB-240 son paneles separados y contienen sus puertos', () => {
  for (const id of ['mikrotik-hex-s-rb760igs', 'inversor-onda-pura-450w-nts450',
    'inversor-ipower-280w-ip35011', 'cargador-npb-240-12tb-13-5a']) {
    const plano = planoVista(ficha(id))!;
    for (const cara of plano.carasFisicas.filter(c => c.id === 'izq' || c.id === 'der')) {
      expect(cruza(cara.caja, plano.carcasa)).toBe(false);
      expect(cara.caja.alto).toBeGreaterThan(100);
      for (const puerto of plano.puertos.filter(p => p.cara === cara.id)) {
        expect(puerto.x).toBeGreaterThanOrEqual(cara.caja.x);
        expect(puerto.y).toBeGreaterThanOrEqual(cara.caja.y);
        expect(puerto.x + puerto.ancho).toBeLessThanOrEqual(cara.caja.x + cara.caja.ancho);
        expect(puerto.y + puerto.alto).toBeLessThanOrEqual(cara.caja.y + cara.caja.alto);
      }
    }
  }
});

test('RB4011 separa sus grupos de cinco Ethernet alrededor del bloque LED', () => {
  const plano = planoVista(ficha('mikrotik-rb4011igs-rm'))!;
  const eth5 = plano.puertos.find(p => p.id === 'eth5')!;
  const eth6 = plano.puertos.find(p => p.id === 'eth6')!;
  expect(eth6.x - (eth5.x + eth5.ancho)).toBeGreaterThan(40);
  expect(plano.leds[0].x).toBeGreaterThan(eth5.x + eth5.ancho);
  expect(plano.leds[0].x).toBeLessThan(eth6.x);
});

test('NTS-450 tiene contacto CA dúplex y RBGPOE un plug RJ45 macho de datos', () => {
  const nts = planoVista(ficha('inversor-onda-pura-450w-nts450'))!;
  expect(nts.puertos.find(p => p.id === 'ac')).toMatchObject({ contactosCa: 2, alto: 46 });
  const inyector = planoVista(ficha('mikrotik-rbgpoe'))!;
  expect(inyector.puertos.find(p => p.id === 'data')?.genero).toBe('macho');
  expect(inyector.puertos.find(p => p.id === 'poe')?.genero).toBeUndefined();
});

test('XTRA: cinco botones y LEDs a la izquierda del LCD', () => {
  const plano = planoVista(ficha('mppt-40a-voc100-xtra4210n'))!;
  expect(plano.botones.map(b => b.etiqueta)).toEqual(['PV/+', 'BATT/→', 'LOAD/−', 'SET', 'ESC']);
  expect(plano.leds.map(l => l.nombre)).toEqual(['PV', 'BATT', 'LOAD']);
  expect(plano.leds.every(l => l.x < plano.pantalla!.x)).toBe(true);
  expect(plano.leds[0].y).toBeLessThan(plano.leds[1].y);
  expect(plano.grupos.map(g => g.etiqueta)).toEqual(['PV', 'BAT', 'LOAD']);
  for (const id of ['pv-p', 'pv-n', 'bat-p', 'bat-n', 'out-p', 'out-n']) {
    const puerto = plano.puertos.find(p => p.id === id)!;
    const signo = plano.rotulos.find(r => r.id === `signo:${id}`)!;
    const nombre = plano.rotulos.find(r => r.id === `puerto:${id}`)!;
    expect(signo.texto).toBe(puerto.polaridad);
    expect(puerto.y + puerto.alto).toBeLessThan(signo.y);
    expect(signo.y + signo.alto).toBeLessThan(nombre.y);
  }
  expect(plano.puertos.find(p => p.id === 'rs485')!.y).toBeGreaterThan(plano.bornera!.division!);
});

test('sin disposición explícita se usa el orden de la ficha', () => {
  const f = ficha('bateria-agm-12v-100ah-pl100d12v2');
  const plano = planoVista({ ...f, frente: { ...f.frente, disposicion: undefined } })!;
  expect(plano.puertos.map(p => p.id)).toEqual(f.puertos.map(p => p.id));
});

test('el respaldo del hEX S sobre carcasa clara usa texto oscuro y deja libre la marca', () => {
  const f = ficha('mikrotik-hex-s-rb760igs');
  const plano = planoVista({ ...f, frente: { ...f.frente, disposicion: undefined } })!;
  expect(plano.colorTextoCarcasa).toBe('#243140');
  const marca = { x: plano.ancho / 2 - 45, y: 53, ancho: 90, alto: 19 };
  for (const p of plano.puertos) expect(cruza(p, marca)).toBe(false);
});

test('familia sin plantilla retorna null y rótulos se abrevian', () => {
  const f = ficha('bateria-agm-12v-100ah-pl100d12v2');
  expect(planoVista({ ...f, vista: 'onu' })).toBeNull();
  expect(rotuloCorto('PV +')).toBe('PV');
  expect(rotuloCorto('Contacto seco LOAD', 7)).toBe('Contac…');
});

test('fibra del site: la OLT tiene 8 PON SC/UPC y el ODF 24 SC/APC en dos filas de 12', () => {
  const olt = planoVista(ficha('olt-deltastream-8p-ds-p7001-08'))!;
  const pon = olt.puertos.filter(p => p.id.startsWith('pon'));
  expect(pon).toHaveLength(8);
  expect(pon.every(p => p.forma === 'optico' && p.pulido === 'UPC')).toBe(true);
  const odf = planoVista(ficha('odf-deslizable-1u-24'))!;
  expect(odf.puertos.every(p => p.forma === 'optico' && p.pulido === 'APC')).toBe(true);
  expect(new Set(odf.puertos.map(p => p.ancla.y)).size).toBe(2);
});
