import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import {
  ESCENA_IMAGEN_ENCARGADO, MEDIDAS_EQUIPO, MM_POR_U, ZONA_SUELTOS, acomodar, armarEscena, moverMontaje, cajaMontaje, medidasEquipo, cuerpoMontaje, puertosFisicos, rutaCable, escalaPantalla, limitesEscena, textoMedida, validarMontajes, type Escena, type Posicion,
} from './index';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');

test('cada equipo con medidas existe en el catálogo', () => {
  for (const id of Object.keys(MEDIDAS_EQUIPO))
    expect(FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${id}.json`), 'utf8'))).id).toBe(id);
});

test('la escena de la imagen del encargado no tiene encimados ni equipos fuera', () => {
  expect(validarMontajes(ESCENA_IMAGEN_ENCARGADO)).toEqual([]);
  const { ancho, alto } = limitesEscena(ESCENA_IMAGEN_ENCARGADO);
  expect(alto).toBeGreaterThanOrEqual(3000);
  expect(ancho).toBeGreaterThan(4500);
});

test('un RB4011 ocupa 1U de 44.45 mm a lo ancho del riel de 19"', () => {
  const rb = ESCENA_IMAGEN_ENCARGADO.montajes.find(m => m.id === 'RB4011 1')!;
  const caja = cajaMontaje(ESCENA_IMAGEN_ENCARGADO, rb);
  expect(caja.alto).toBeCloseTo(MM_POR_U);
  expect(caja.ancho).toBeCloseTo(482.6);
});

test('dos equipos en la misma U se marcan como encimados', () => {
  const escena: Escena = { ...ESCENA_IMAGEN_ENCARGADO, montajes: [
    { id: 'a', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 5 } },
    { id: 'b', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 5 } },
  ] };
  expect(validarMontajes(escena).map(h => h.codigo)).toEqual(['ENCIMADOS']);
});

test('un equipo fuera del rack o del gabinete no cabe', () => {
  const escena: Escena = { ...ESCENA_IMAGEN_ENCARGADO, montajes: [
    { id: 'arriba', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 25 } },
    { id: 'orilla', modeloId: 'inversor-ipower-280w-ip35011', estructuraId: 'gabinete', posicion: { xMm: 300, yMm: 30 } },
  ] };
  expect(validarMontajes(escena).map(h => [h.codigo, h.montajes[0]])).toEqual([['NO_CABE', 'arriba'], ['NO_CABE', 'orilla']]);
});

test('barra de escala redonda y razón 1:N con px de 96 ppp', () => {
  const e = escalaPantalla(0.2);
  expect(e.barraMm).toBe(500);
  expect(e.barraPx).toBeCloseTo(100);
  expect(e.razon).toBeCloseTo(18.9, 1);
  expect(textoMedida(3000)).toBe('3 m');
  expect(textoMedida(445)).toBe('44.5 cm');
});

const fichaDe = (id: string) => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, `${id}.json`), 'utf8')));
const extremo = (montajeId: string, puertoId: string) => {
  const m = ESCENA_IMAGEN_ENCARGADO.montajes.find(x => x.id === montajeId)!;
  const puerto = puertosFisicos(fichaDe(m.modeloId), cuerpoMontaje(ESCENA_IMAGEN_ENCARGADO, m)).find(p => p.id === puertoId)!;
  return { estructuraId: m.estructuraId, puerto };
};

test('los puertos del RB4011 caben en su frente y el de la PowerBeam sale por abajo', () => {
  const rb = ESCENA_IMAGEN_ENCARGADO.montajes.find(x => x.id === 'RB4011 1')!;
  const cuerpo = cuerpoMontaje(ESCENA_IMAGEN_ENCARGADO, rb);
  expect(cuerpo.ancho).toBe(228);
  const frente = puertosFisicos(fichaDe(rb.modeloId), cuerpo).filter(p => p.cara === 'frente');
  expect(frente.map(p => p.id)).toEqual(['sfp1', 'eth1', 'eth2', 'eth3', 'eth4', 'eth5', 'eth6', 'eth7', 'eth8', 'eth9', 'eth10']);
  for (const p of frente) expect(p.x).toBeGreaterThanOrEqual(cuerpo.x);
  const pb = extremo('PowerBeam M2', 'eth0');
  expect(pb.puerto.cara).toBe('abajo');
  expect(pb.puerto.conectable).toBe(true);
});

test('un cable de la PowerBeam al hEX S baja por la torre y mide más de 3 m', () => {
  const ruta = rutaCable(ESCENA_IMAGEN_ENCARGADO, extremo('PowerBeam M2', 'eth0'), extremo('hEX S', 'eth5'), 0);
  expect(ruta.puntos[1][1]).toBe(60);
  expect(ruta.largoMm).toBeGreaterThan(3000);
  expect(ruta.largoMm % 100).toBe(0);
});

test('entre dos RB4011 del mismo rack el cable va por el costado y es corto', () => {
  const ruta = rutaCable(ESCENA_IMAGEN_ENCARGADO, extremo('RB4011 1', 'eth2'), extremo('RB4011 2', 'eth2'), 0);
  expect(ruta.largoMm).toBeLessThan(1000);
});

describe('escena armada desde el lienzo', () => {
  const rb = medidasEquipo('mikrotik-rb4011igs-rm');
  const hex = medidasEquipo('mikrotik-hex-s-rb760igs');

  test('sin hoja de datos se usan medidas aproximadas de su tipo', () => {
    const bateria = FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, 'bateria-agm-12v-100ah-pl100d12v2.json'), 'utf8')));
    const med = medidasEquipo(bateria.id, bateria);
    expect(med.anchoMm).toBeGreaterThan(200);
    expect(med.fuente).toMatch(/^aprox\./);
  });

  test('en el rack se acomoda de arriba hacia abajo', () => {
    expect(acomodar('eirl-5524', [], { modeloId: 'mikrotik-rb4011igs-rm', medidas: rb })).toEqual({ u: 24 });
    const ocupado = [{ id: 'a', modeloId: 'mikrotik-rb4011igs-rm', medidas: rb, posicion: { u: 24 } }];
    expect(acomodar('eirl-5524', ocupado, { modeloId: 'mikrotik-rb4011igs-rm', medidas: rb })).toEqual({ u: 23 });
  });

  test('en el gabinete ya lleno no hay lugar', () => {
    const bateria = { anchoMm: 330, altoMm: 220, fondoMm: 173, cara: 'frente' as const, fuente: 'aprox.' };
    const primera = acomodar('pst-5030-30a', [], { modeloId: 'b', medidas: bateria });
    expect(primera).not.toBeNull();
    expect(acomodar('pst-5030-30a', [{ id: 'b1', modeloId: 'b', medidas: bateria, posicion: primera! }], { modeloId: 'b', medidas: bateria })).toBeNull();
  });

  test('respeta el lugar guardado y acomoda solo a los demás', () => {
    const { escena, sinLugar, acomodados } = armarEscena(
      [{ id: 'torre', estructura: 'stz-45', nombre: 'Torre' }, { id: 'rack', estructura: 'eirl-5524', nombre: 'Rack' }],
      [
        { id: 'r1', modeloId: 'mikrotik-rb4011igs-rm', lugarId: 'rack', nombre: 'RB 1', medidas: rb, posicion: { u: 10 } },
        { id: 'r2', modeloId: 'mikrotik-rb4011igs-rm', lugarId: 'rack', nombre: 'RB 2', medidas: rb },
        { id: 'h', modeloId: 'mikrotik-hex-s-rb760igs', lugarId: 'rack', nombre: 'hEX', medidas: hex, posicion: { alturaMm: 100 } },
      ]);
    expect(escena.estructuras[1].xMm).toBeGreaterThan(450);
    expect(escena.montajes.find(m => m.id === 'r1')!.posicion).toEqual({ u: 10 });
    expect(acomodados.get('r2')).toEqual({ u: 24 });
    // una posición de torre no sirve en el rack: se acomoda de nuevo
    expect(acomodados.get('h')).toEqual({ u: 23 });
    expect(sinLugar).toEqual([]);
    expect(validarMontajes(escena)).toEqual([]);
  });
});

test('equipos del site: OLT y ODF caben en el rack de 24U y la antena sectorial con su Rocket en la torre', () => {
  const rack = ['olt-deltastream-8p-ds-p7001-08', 'odf-deslizable-1u-24', 'switch-8p-metalico-ls108g'];
  const torre = ['antena-sectorial-am-5g19-120', 'ubiquiti-rocket-5ac-lite'];
  const { escena, sinLugar } = armarEscena(
    [{ id: 'r', estructura: 'eirl-5524', nombre: 'Rack' }, { id: 't', estructura: 'stz-45', nombre: 'Torre' }],
    [...rack.map(id => ({ id, modeloId: id, lugarId: 'r', nombre: id, medidas: medidasEquipo(id) })),
      ...torre.map(id => ({ id, modeloId: id, lugarId: 't', nombre: id, medidas: medidasEquipo(id) }))]);
  expect(sinLugar).toEqual([]);
  expect(validarMontajes(escena)).toEqual([]);
  expect(cajaMontaje(escena, escena.montajes.find(m => m.id === 'olt-deltastream-8p-ds-p7001-08')!).alto).toBeCloseTo(MM_POR_U);
});

// --- Equipos flotantes y mover sin encimar ni salirse ---

const med = (id: string) => medidasEquipo(id);
const equipo = (id: string, modeloId: string, lugarId: string | null, posicion?: Posicion) =>
  ({ id, modeloId, lugarId, nombre: id, medidas: med(modeloId), posicion });

test('un equipo sin contenedor flota en la zona "Sin contenedor", al final y en fila', () => {
  const { escena } = armarEscena([{ id: 'torre', estructura: 'stz-45', nombre: 'Torre' }], [
    equipo('plato', 'antena-plato-25dbi-c060900d021a', 'torre'),
    equipo('suelto 1', 'mikrotik-hex-s-rb760igs', null),
    equipo('suelto 2', 'switch-8p-metalico-ls108g', null),
  ]);
  expect(escena.estructuras.map(e => e.id)).toEqual(['torre', ZONA_SUELTOS]);
  const s1 = cajaMontaje(escena, escena.montajes.find(m => m.id === 'suelto 1')!);
  const s2 = cajaMontaje(escena, escena.montajes.find(m => m.id === 'suelto 2')!);
  expect(s1.x).toBeGreaterThan(450);
  expect(s1.y).toBe(0);
  expect(s2.x).toBeGreaterThan(s1.x + s1.ancho);
  expect(validarMontajes(escena)).toEqual([]);
  // su cable corre a ras de suelo
  const ruta = rutaCable(escena, { estructuraId: ZONA_SUELTOS, puerto: { ...s1, id: 'a', nombre: 'a', familia: 'RJ45', cara: 'frente', conectable: true } },
    { estructuraId: ZONA_SUELTOS, puerto: { ...s2, id: 'b', nombre: 'b', familia: 'RJ45', cara: 'frente', conectable: true } }, 0);
  expect(ruta.puntos[1][1]).toBe(60);
});

test('un equipo que no cabe en su contenedor también flota, marcado', () => {
  const muchos = Array.from({ length: 9 }, (_, i) => equipo(`plato ${i}`, 'antena-plato-25dbi-c060900d021a', 'torre'));
  const { escena, sinLugar } = armarEscena([{ id: 'torre', estructura: 'stz-45', nombre: 'Torre' }], muchos);
  expect(sinLugar.length).toBeGreaterThan(0);
  const flotando = escena.montajes.filter(m => m.estructuraId === ZONA_SUELTOS);
  expect(flotando.map(m => m.id)).toEqual(sinLugar.map(e => e.id));
  expect(flotando.every(m => m.noCabeEn === 'torre')).toBe(true);
});

const torreConDos = () => armarEscena([{ id: 'torre', estructura: 'stz-45', nombre: 'Torre' }], [
  equipo('plato', 'antena-plato-25dbi-c060900d021a', 'torre', { alturaMm: 2500 }),
  equipo('sector', 'antena-sectorial-am-5g19-120', 'torre', { alturaMm: 1700 }),
]).escena;

test('en la torre, al tocar a otro equipo intercambian lugares sin encimarse', () => {
  const escena = torreConDos();
  let r = moverMontaje(escena, 'plato', { dx: 0, dy: -1 });
  let e = escena;
  // baja de 100 en 100 mm hasta tocar a la sectorial
  while (r.tipo === 'movido') {
    e = { ...e, montajes: e.montajes.map(m => r.tipo === 'movido' && r.posiciones[m.id] ? { ...m, posicion: r.posiciones[m.id] } : m) };
    r = moverMontaje(e, 'plato', { dx: 0, dy: -1 });
  }
  expect(r.tipo).toBe('intercambio');
  if (r.tipo !== 'intercambio') return;
  expect(r.con).toBe('sector');
  const final: Escena = { ...e, montajes: e.montajes.map(m => r.posiciones[m.id] ? { ...m, posicion: r.posiciones[m.id] } : m) };
  expect(validarMontajes(final)).toEqual([]);
  const alto = (id: string) => (final.montajes.find(m => m.id === id)!.posicion as { alturaMm: number }).alturaMm;
  expect(alto('plato')).toBeLessThan(alto('sector'));
});

test('en el rack se intercambian aunque ocupen distintas U', () => {
  const escena: Escena = { estructuras: [{ id: 'rack', estructura: 'eirl-5524', xMm: 0 }], montajes: [
    { id: 'olt', modeloId: 'olt-deltastream-8p-ds-p7001-08', estructuraId: 'rack', posicion: { u: 10 } },
    { id: 'switch', modeloId: 'switch-16p-tl-sg1016d', estructuraId: 'rack', posicion: { u: 11 }, medidas: { ...med('switch-16p-tl-sg1016d'), altoMm: 80 } },
  ] };
  const r = moverMontaje(escena, 'olt', { dx: 0, dy: 1 });
  expect(r).toEqual({ tipo: 'intercambio', con: 'switch', posiciones: { switch: { u: 10 }, olt: { u: 12 } } });
});

test('si el paso lo saca de la estructura, no se mueve y pregunta', () => {
  const escena = torreConDos();
  const arriba = { ...escena, montajes: escena.montajes.map(m => m.id === 'plato' ? { ...m, posicion: { alturaMm: 2990 } } : m) };
  expect(moverMontaje(arriba, 'plato', { dx: 0, dy: 1 })).toEqual({ tipo: 'saldria' });
  const rack: Escena = { estructuras: [{ id: 'rack', estructura: 'eirl-5524', xMm: 0 }], montajes: [
    { id: 'rb', modeloId: 'mikrotik-rb4011igs-rm', estructuraId: 'rack', posicion: { u: 1 } }] };
  expect(moverMontaje(rack, 'rb', { dx: 0, dy: -1 })).toEqual({ tipo: 'saldria' });
});

test('en el gabinete, si no caben al intercambiar, no se mueve y avisa', () => {
  const escena: Escena = { estructuras: [{ id: 'gab', estructura: 'pst-5030-30a', xMm: 0, nombre: 'Gabinete' }], montajes: [
    { id: 'hex', nombre: 'hEX S', modeloId: 'mikrotik-hex-s-rb760igs', estructuraId: 'gab', posicion: { xMm: 0, yMm: 196 } },
    { id: 'mppt', nombre: 'MPPT', modeloId: 'mppt-30a-voc100-xtra3210n', estructuraId: 'gab', posicion: { xMm: 0, yMm: 30 } },
  ] };
  const r = moverMontaje(escena, 'hex', { dx: 0, dy: -1 });
  expect(r.tipo).toBe('bloqueado');
  if (r.tipo === 'bloqueado') expect(r.mensaje).toContain('No se pueden intercambiar');
});

test('en el gabinete dos equipos del mismo tamaño se intercambian', () => {
  const escena: Escena = { estructuras: [{ id: 'gab', estructura: 'pst-5030-30a', xMm: 0 }], montajes: [
    { id: 'a', modeloId: 'mikrotik-hex-s-rb760igs', estructuraId: 'gab', posicion: { xMm: 10, yMm: 100 } },
    { id: 'b', modeloId: 'mikrotik-hex-s-rb760igs', estructuraId: 'gab', posicion: { xMm: 130, yMm: 100 } },
  ] };
  expect(moverMontaje(escena, 'a', { dx: 1, dy: 0 })).toEqual({ tipo: 'intercambio', con: 'b', posiciones: { a: { xMm: 130, yMm: 100 }, b: { xMm: 10, yMm: 100 } } });
});
