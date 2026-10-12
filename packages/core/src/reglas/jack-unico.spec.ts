import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema, type FichaModelo } from '../ficha';
import { conductoresDeCable, entradaJackUnica, nombreDeConector, plugUnico, poloPrincipalDeJack } from './cable-par';
import { validarOcupacion } from './ocupacion';
import { planoVista } from '../vista';

const ficha = (slug: string): FichaModelo => FichaModeloSchema.parse(JSON.parse(readFileSync(
  resolve(__dirname, '../../../db/catalogo/fichas', `${slug}.json`), 'utf8')));
const puerto = (f: FichaModelo, id: string) => f.puertos.find(p => p.id === id)!;
const ids = (pares: ReturnType<typeof conductoresDeCable>) => pares.map(([a, b]) => `${a.id}>${b.id}`);

const eliminador = ficha('eliminador-hex-s-24v-1-2a'), hex = ficha('mikrotik-hex-s-rb760igs');
const mppt = ficha('mppt-40a-voc100-xtra4210n'), tplink = ficha('router-wisp-tl-wr840n');

describe('un plug y una entrada: no hay forma de conectarlos al revés', () => {
  test.each([['dc-p', 'dc-n'], ['dc-n', 'dc-p'], ['dc-n', 'dc-n'], ['dc-p', 'dc-p']])(
    'tocar %s del plug y %s de la entrada conecta positivo con positivo', (origen, destino) => {
      const pares = conductoresDeCable(
        { ficha: eliminador, puerto: puerto(eliminador, origen) }, { ficha: hex, puerto: puerto(hex, destino) });

      expect(ids(pares)).toEqual(['dc-p>dc-p', 'dc-n>dc-n']);
    });

  test('hacia bornes sueltos sí importa cuál se toca', () => {
    const pares = conductoresDeCable(
      { ficha: mppt, puerto: puerto(mppt, 'out-n') }, { ficha: hex, puerto: puerto(hex, 'dc-p') });

    expect(ids(pares)).toEqual(['out-n>dc-p', 'out-p>dc-n']);
  });
});

describe('el jack tiene una sola identidad', () => {
  test('cualquiera de sus polos se resuelve al mismo punto', () => {
    expect(poloPrincipalDeJack(hex, puerto(hex, 'dc-n')).id).toBe('dc-p');
    expect(poloPrincipalDeJack(hex, puerto(hex, 'dc-p')).id).toBe('dc-p');
  });

  test('un borne o un puerto de datos no cambian', () => {
    expect(poloPrincipalDeJack(mppt, puerto(mppt, 'out-n')).id).toBe('out-n');
    expect(poloPrincipalDeJack(hex, puerto(hex, 'eth2')).id).toBe('eth2');
  });

  test('se nombra como lo ve el usuario: plug CD y entrada CD', () => {
    expect(nombreDeConector(eliminador, puerto(eliminador, 'dc-n'))).toBe('plug CD');
    expect(nombreDeConector(hex, puerto(hex, 'dc-n'))).toBe('entrada CD');
    expect(nombreDeConector(hex, puerto(hex, 'dc-p'))).toBe('entrada CD');
  });

  test('los demás puertos conservan su nombre corto', () => {
    expect(nombreDeConector(hex, puerto(hex, 'eth5'))).toBe('eth5');
    expect(nombreDeConector(mppt, puerto(mppt, 'out-p'))).toBe('out-p');
  });

  test('el aviso de jack ocupado habla de la entrada CD, no de un polo', () => {
    const ocupado = validarOcupacion(
      [{ id: 'c1', desde: 'otro', puertoDesde: 'dc-n', hacia: 'hex', puertoHacia: 'dc-n' }],
      { equipoId: 'eli', ficha: eliminador, puerto: puerto(eliminador, 'dc-n') },
      { equipoId: 'hex', ficha: hex, puerto: puerto(hex, 'dc-n') });

    expect(ocupado?.mensaje).toContain('entrada CD');
    expect(ocupado?.mensaje).not.toMatch(/dc-[pn]/);
  });
});

describe('basta tocar el equipo cuando solo tiene una entrada CD', () => {
  test('el hEX S y el TL-WR840N tienen una sola entrada de jack', () => {
    expect(entradaJackUnica(hex)?.id).toBe('dc-p');
    expect(entradaJackUnica(tplink)?.id).toBe('dc-p');
  });

  test('el eliminador tiene un solo plug, así que también basta tocarlo a él', () => {
    expect(plugUnico(eliminador)?.id).toBe('dc-p');
    expect(plugUnico(hex)).toBeUndefined();
  });

  test('un equipo sin jack de entrada no ofrece ese atajo', () => {
    expect(entradaJackUnica(mppt)).toBeUndefined();
    expect(entradaJackUnica(eliminador)).toBeUndefined();
  });
});

describe('el dibujo rotula el jack una sola vez', () => {
  test.each(['mikrotik-hex-s-rb760igs', 'router-wisp-tl-wr840n', 'mikrotik-rb4011igs-rm', 'mikrotik-rbgpoe'])(
    '%s dice «entrada CD» y no muestra dc-p ni dc-n', slug => {
      const rotulos = planoVista(ficha(slug)).rotulos.filter(r => r.id.startsWith('puerto:dc-'));

      expect(rotulos.map(r => r.texto)).toEqual(['entrada CD']);
    });
});
