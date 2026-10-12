import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema, type FichaModelo } from '../ficha';
import { validarConexion } from './motor';

const ficha = (slug: string): FichaModelo => FichaModeloSchema.parse(JSON.parse(readFileSync(
  resolve(__dirname, '../../../db/catalogo/fichas', `${slug}.json`), 'utf8')));
const lado = (modelo: FichaModelo, puertoId: string, equipoId: string) =>
  ({ modelo, puerto: modelo.puertos.find(p => p.id === puertoId)!, equipoId });

const hex = ficha('mikrotik-hex-s-rb760igs'), rb4011 = ficha('mikrotik-rb4011igs-rm'), tplink = ficha('router-wisp-tl-wr840n');
const mppt = ficha('mppt-40a-voc100-xtra4210n'), linea = ficha('linea-cd-bateria-solar');
const convertidor = ficha('convertidor-cd-12-24'), bateria = ficha('bateria-agm-12v-100ah-pl100d12v2');
const eliminador = ficha('eliminador-hex-s-24v-1-2a');

const codigos = (r: ReturnType<typeof validarConexion>) => r.hallazgos.map(h => h.codigo);

describe('a la entrada CD de jack solo entra el plug de un eliminador', () => {
  test.each([
    ['LOAD del controlador', mppt, 'out-p'],
    ['línea CD', linea, 'out-1-p'],
    ['convertidor', convertidor, 'out-p'],
    ['borne de batería', bateria, 't-p'],
  ] as const)('bloquea los cables sueltos desde %s hacia el jack del hEX S', (_, fuente, puertoId) => {
    const resultado = validarConexion(lado(fuente, puertoId, 'f'), lado(hex, 'dc-p', 'h'));

    expect(resultado.nivel).toBe('BLOQUEO');
    expect(codigos(resultado)).toContain('JACK_SOLO_PLUG');
  });

  test('también bloquea el polo negativo y el sentido contrario del toque', () => {
    expect(validarConexion(lado(mppt, 'out-n', 'f'), lado(hex, 'dc-n', 'h')).nivel).toBe('BLOQUEO');
    expect(validarConexion(lado(hex, 'dc-p', 'h'), lado(mppt, 'out-p', 'f')).nivel).toBe('BLOQUEO');
  });

  test.each([['RB4011', rb4011], ['TL-WR840N', tplink]] as const)('aplica igual al %s', (_, router) => {
    const resultado = validarConexion(lado(mppt, 'out-p', 'f'), lado(router, 'dc-p', 'r'));

    expect(codigos(resultado)).toContain('JACK_SOLO_PLUG');
  });

  test('el mensaje le explica al aprendiz qué usar', () => {
    const [hallazgo] = validarConexion(lado(mppt, 'out-p', 'f'), lado(hex, 'dc-p', 'h')).hallazgos
      .filter(h => h.codigo === 'JACK_SOLO_PLUG');

    expect(hallazgo.mensaje).toMatch(/dos cables sueltos/);
    expect(`${hallazgo.mensaje} ${hallazgo.sugerencia}`).toMatch(/eliminador/);
  });

  test('el plug del eliminador original sí entra', () => {
    const resultado = validarConexion(lado(eliminador, 'dc-p', 'e'), lado(hex, 'dc-p', 'h'));

    expect(resultado.nivel).not.toBe('BLOQUEO');
  });

  test('entre bornes sueltos la regla no interviene', () => {
    const resultado = validarConexion(lado(mppt, 'bat-p', 'f'), lado(bateria, 't-p', 'b'));

    expect(codigos(resultado)).not.toContain('JACK_SOLO_PLUG');
  });
});
