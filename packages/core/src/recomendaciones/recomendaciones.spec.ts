import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from '../ficha';
import type { ConexionDiagrama } from '../reglas/magnitudes';
import { recomendar, type EquipoRecomendacion } from '.';

const dir = resolve(__dirname, '../../../db/catalogo/fichas');
const catalogo = readdirSync(dir).filter(n => n.endsWith('.json'))
  .map(n => FichaModeloSchema.parse(JSON.parse(readFileSync(resolve(dir, n), 'utf8'))));
const e = (id: string, modeloId: string, ajustes?: Record<string, string>): EquipoRecomendacion => ({ id, modeloId, nombre: id, ajustes });
const c = (desde: string, puertoDesde: string, hacia: string, puertoHacia: string): ConexionDiagrama =>
  ({ id: `${desde}.${puertoDesde}>${hacia}.${puertoHacia}`, desde, puertoDesde, hacia, puertoHacia });
const par = (desde: string, a: string, hacia: string, b: string) => [c(desde, `${a}-p`, hacia, `${b}-p`), c(desde, `${a}-n`, hacia, `${b}-n`)];

/** El armado del plan: 2 paneles, XTRA4210N, LiFePO4 de 200 Ah, IP350, regleta, hEX S con su eliminador, inyector y LiteBeam. */
const equipos = [
  e('P1', 'panel-epcom-150w-epl15012'), e('P2', 'panel-epcom-150w-epl15012'), e('XTRA', 'mppt-40a-voc100-xtra4210n'),
  e('BAT', 'bateria-lifepo4-12v-200ah-li200a12cv'), e('INV', 'inversor-ipower-280w-ip35011'), e('REG', 'regleta-6-tomas'),
  e('ELIM', 'eliminador-hex-s-24v-1-2a'), e('HEX', 'mikrotik-hex-s-rb760igs'), e('INY', 'inyector-litebeam-m5-24v-0-2a'),
  e('LB', 'ubiquiti-litebeam-m5-23'),
];

describe('recomendar', () => {
  it('lienzo vacío', () => {
    expect(recomendar(catalogo, [], [])).toEqual({ pasos: [], pendientes: 0, vacio: true });
  });

  it('ordena la conexión como el manual: batería, carga (el hEX S puede ir en LOAD) y paneles; después el inversor y el inyector', () => {
    const { pasos } = recomendar(catalogo, equipos, []);
    const conectar = pasos.filter(p => p.fase === 'conectar' && p.puertos).map(p => p.id);
    expect(conectar).toEqual(['XTRA-0', 'XTRA-1', 'XTRA-2', 'INV-0', 'INV-1', 'INY-0', 'INY-1', 'INY-2']);
    const orden = pasos.map(p => p.fase);
    expect(orden.indexOf('conectar')).toBeGreaterThan(orden.lastIndexOf('preparar'));
    expect(orden.indexOf('energizar')).toBeGreaterThan(orden.lastIndexOf('conectar'));
    expect(orden.indexOf('desconectar')).toBeGreaterThan(orden.lastIndexOf('energizar'));
  });

  it('la batería del XTRA lleva fusible de 50 a 80 A a 15 cm y el perfil LiFePO4 va antes de los paneles', () => {
    const { pasos } = recomendar(catalogo, equipos, []);
    const bateria = pasos.find(p => p.id === 'XTRA-0')!;
    expect(bateria.texto).toContain('fusible de 50 a 80 A a no más de 15 cm');
    expect(bateria.fuente).toContain('XTRA-N, Paso 2');
    const ids = pasos.map(p => p.id);
    expect(ids.indexOf('XTRA-perfil')).toBeGreaterThan(ids.indexOf('XTRA-0'));
    expect(ids.indexOf('XTRA-perfil')).toBeLessThan(ids.indexOf('XTRA-2'));
    expect(pasos.find(p => p.id === 'XTRA-perfil')).toMatchObject({ estado: 'pendiente', fuente: 'Manual EPCOM LiFePO4, §4' });
  });

  it('marca hecho lo que ya está conectado y cuenta lo pendiente', () => {
    const conexiones = [...par('BAT', 't', 'XTRA', 'bat'), ...par('P1', 'pv', 'XTRA', 'pv')];
    const lifepo4 = equipos.map(x => x.id === 'XTRA' ? { ...x, ajustes: { perfilBateria: 'lifepo4' } } : x);
    const r = recomendar(catalogo, lifepo4, conexiones);
    const estado = (id: string) => r.pasos.find(p => p.id === id)?.estado;
    expect(estado('XTRA-0')).toBe('hecho');
    expect(estado('XTRA-perfil')).toBe('hecho');
    expect(estado('XTRA-2')).toBe('hecho');
    expect(r.pasos.find(p => p.id === 'XTRA-2')!.texto).toContain('Voc del arreglo: 22.4 V, dentro del máximo de 100 V');
    expect(estado('INV-0')).toBe('pendiente');
    expect(r.pendientes).toBe(3);
    expect(estado('XTRA-1')).toBe('info');
  });

  it('avisa si el inversor cuelga de la salida LOAD', () => {
    const r = recomendar(catalogo, equipos, [...par('BAT', 't', 'XTRA', 'bat'), ...par('XTRA', 'out', 'INV', 'dc')]);
    const inversor = r.pasos.find(p => p.id === 'INV-0')!;
    expect(inversor.estado).toBe('revisar');
    expect(inversor.texto).toContain('directo a la batería');
  });

  it('un cable con BLOQUEO queda en revisar y dice por qué; el perfil del controlador va en su propio paso', () => {
    const r = recomendar(catalogo, equipos, par('BAT', 't', 'XTRA', 'bat'));
    expect(r.pasos.find(p => p.id === 'XTRA-0')!.estado).toBe('hecho');
    expect(r.pasos.find(p => p.id === 'XTRA-perfil')!.estado).toBe('pendiente');
    const cruzado = recomendar(catalogo, equipos, [c('BAT', 't-p', 'XTRA', 'bat-n'), c('BAT', 't-n', 'XTRA', 'bat-p')]);
    expect(cruzado.pasos.find(p => p.id === 'XTRA-0')!.estado).toBe('revisar');
  });

  it('el Tracer AN avisa de la polaridad de la batería', () => {
    const r = recomendar(catalogo, [e('T', 'mppt-80a-voc200-tracer8420an'), e('B', 'bateria-agm-12v-100ah-pl100d12v2')], []);
    expect(r.pasos.find(p => p.peligro === 'polaridad')?.texto).toContain('polaridad');
    expect(r.pasos.filter(p => p.fase === 'conectar' && p.puertos).map(p => p.id)).toEqual(['T-0', 'T-1']);
  });

  it('solo equipos de red: sin pasos solares', () => {
    const r = recomendar(catalogo, [e('HEX', 'mikrotik-hex-s-rb760igs'), e('SW', 'switch-8p-metalico-ls108g')], []);
    expect(r.pasos.some(p => p.fase === 'preparar' && p.peligro === 'voltaje-fv')).toBe(false);
    expect(r.vacio).toBe(false);
  });

  it('para desconectar dice qué se queda sin energía', () => {
    const conexiones = [...par('BAT', 't', 'XTRA', 'bat'), ...par('P1', 'pv', 'XTRA', 'pv'), ...par('BAT', 't', 'INV', 'dc'),
      c('INV', 'ac', 'REG', 'ac-in'), c('REG', 'ac-out-1', 'ELIM', 'ac-in'), ...par('ELIM', 'dc', 'HEX', 'dc')];
    const r = recomendar(catalogo, equipos, conexiones);
    const inversor = r.pasos.find(p => p.id === 'desconectar-INV')!;
    expect(inversor.texto).toContain('Apaga las cargas');
    expect(inversor.sinEnergia).toEqual(expect.arrayContaining(['REG', 'ELIM', 'HEX']));
    expect(inversor.sinEnergiaIds).toEqual(expect.arrayContaining(['REG', 'ELIM', 'HEX']));
    const ids = r.pasos.filter(p => p.fase === 'desconectar').map(p => p.id);
    expect(ids.indexOf('desconectar-INV')).toBeLessThan(ids.indexOf('desconectar-XTRA'));
    expect(r.pasos.find(p => p.id === 'desconectar-XTRA')!.texto).toContain('PV, BAT');
    // quitar el controlador solo deja de cargar la batería: nada se apaga en ese momento
    expect(r.pasos.find(p => p.id === 'desconectar-XTRA')).toMatchObject({ sinEnergia: [], peligro: 'descarga' });
  });

  it('las notas de un mismo modelo salen una vez', () => {
    const dos = [e('X1', 'mppt-40a-voc100-xtra4210n'), e('X2', 'mppt-40a-voc100-xtra4210n')];
    const notas = recomendar(catalogo, dos, []).pasos.filter(p => p.texto.startsWith('Deja abiertos'));
    expect(notas).toHaveLength(1);
    expect(notas[0].equipos).toEqual(['X1', 'X2']);
  });

  it('un paso pendiente señala los bornes libres del otro lado', () => {
    const r = recomendar(catalogo, equipos, []);
    expect(r.pasos.find(p => p.id === 'XTRA-0')!.destinos).toEqual([{ equipo: 'BAT', puerto: 't-p' }, { equipo: 'BAT', puerto: 't-n' }]);
    expect(r.pasos.find(p => p.id === 'INY-0')!.destinos).toEqual([{ equipo: 'LB', puerto: 'eth0' }]);
    const hecho = recomendar(catalogo, equipos, par('BAT', 't', 'XTRA', 'bat'));
    expect(hecho.pasos.find(p => p.id === 'XTRA-0')!.destinos).toBeUndefined();
  });

  it('no propone bornes marcados en campo, y dice por qué no hay dónde conectar', () => {
    const r = recomendar(catalogo, equipos, [], { noDisponibles: new Set(['LB:eth0']) });
    const iny = r.pasos.find(p => p.id === 'INY-0')!;
    expect(iny.destinos).toBeUndefined();
    expect(iny.texto).toContain('marcados como No funciona o Deshabilitado');
    // otros pasos no cambian
    expect(r.pasos.find(p => p.id === 'XTRA-0')!.destinos).toEqual([{ equipo: 'BAT', puerto: 't-p' }, { equipo: 'BAT', puerto: 't-n' }]);
  });

  it('paneles antes que la batería: fuera de orden, aunque el lienzo no tenga fechas', () => {
    const r = recomendar(catalogo, equipos, par('P1', 'pv', 'XTRA', 'pv'));
    const paneles = r.pasos.find(p => p.id === 'XTRA-2')!;
    expect(paneles.fueraDeOrden).toBe(true);
    expect(paneles.estado).toBe('hecho');
    expect(paneles.texto).toContain('primero va BAT');
  });

  it('con fechas: la batería dibujada después de los paneles también se avisa', () => {
    const fecha = (cs: ConexionDiagrama[], t: number) => cs.map(x => ({ ...x, creadoEn: t }));
    const r = recomendar(catalogo, equipos, [...fecha(par('P1', 'pv', 'XTRA', 'pv'), 1), ...fecha(par('BAT', 't', 'XTRA', 'bat'), 2)]);
    expect(r.pasos.find(p => p.id === 'XTRA-2')!.fueraDeOrden).toBe(true);
    const enOrden = recomendar(catalogo, equipos, [...fecha(par('BAT', 't', 'XTRA', 'bat'), 1), ...fecha(par('P1', 'pv', 'XTRA', 'pv'), 2)]);
    expect(enOrden.pasos.some(p => p.fueraDeOrden)).toBe(false);
  });

  it('notas de red y PoE: adaptador de Ubiquiti, hEX S y Cambium', () => {
    const r = recomendar(catalogo, [...equipos, e('F130', 'cambium-epmp-force-130'), e('IC', 'inyector-cambium-force130-24v')], []);
    expect(r.pasos.find(p => p.id === 'INY-0')!.fuente).toBe('Guía rápida LiteBeam M5');
    expect(r.pasos.some(p => p.texto.includes('no conectes también el eliminador') && p.equipos.includes('HEX'))).toBe(true);
    expect(r.pasos.some(p => p.fase === 'preparar' && p.texto.includes('adaptador PoE de Cambium'))).toBe(true);
  });
});
