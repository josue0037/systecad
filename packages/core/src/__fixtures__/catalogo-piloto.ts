import type { FichaModelo } from '../ficha';

function ficha(datos: Omit<FichaModelo, 'fidelidad' | 'frente' | 'estados'>): FichaModelo {
  return {
    ...datos,
    fidelidad: { fuente: 'Piloto visualizador de conexiones, data.js' },
    frente: { pantalla: false, leds: [], botones: [] },
    estados: [],
  };
}

export const CATALOGO_PILOTO: FichaModelo[] = [
  ficha({
    id: 'm-panel', modelo: 'Módulo solar HI-MO X10 HPBC 540 W', marca: 'LONGi', sigla: 'Panel 540 W', vista: 'panel-fv', rol: 'panel-fv',
    puertos: [
      { id: 'pv-p', nombre: 'PV + (MC4)', tipo: 'FV', conector: { familia: 'MC4', genero: 'macho' }, polaridad: '+', voc: 49.6, v: 49.6, imax: 13, nota: 'Voc 49.6 V · Imp 13 A · cable solar 6 mm²' },
      { id: 'pv-n', nombre: 'PV − (MC4)', tipo: 'FV', conector: { familia: 'MC4', genero: 'hembra' }, polaridad: '-', voc: 49.6, v: 49.6, imax: 13, nota: 'Voc 49.6 V · Imp 13 A · cable solar 6 mm²' },
    ],
  }),
  ficha({
    id: 'm-mppt', modelo: 'Controlador MPPT 40 A · Voc máx 100 V · litio', marca: 'inventario', sigla: 'MPPT 40 A', vista: 'controlador-mppt', rol: 'controlador-mppt',
    puertos: [
      { id: 'pv-p', nombre: 'PV +', tipo: 'FV', conector: { familia: 'MC4', genero: 'hembra' }, polaridad: '+', vmax: 100, v: 49.6, imax: 14, nota: 'Entrada PV · Voc máx 100 V' },
      { id: 'pv-n', nombre: 'PV −', tipo: 'FV', conector: { familia: 'MC4', genero: 'macho' }, polaridad: '-', vmax: 100, v: 49.6, imax: 14, nota: 'Entrada PV · Voc máx 100 V' },
      { id: 'bat-p', nombre: 'BAT +', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '+', v: 12, imax: 40, quimicas: ['LiFePO4', 'AGM'], nota: 'Batería 12 V · hasta 40 A' },
      { id: 'bat-n', nombre: 'BAT −', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '-', v: 12, imax: 40, quimicas: ['LiFePO4', 'AGM'], nota: 'Batería 12 V · hasta 40 A' },
    ],
  }),
  ficha({
    id: 'm-agm', modelo: 'Batería AGM 12 V · 120 Ah · terminal T4', marca: 'inventario', sigla: 'AGM 120 Ah', vista: 'bateria', rol: 'bateria', quimica: 'AGM',
    puertos: [
      { id: 't-p', nombre: 'T +', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'T4' }, polaridad: '+', v: 12, imax: 45, nota: 'Terminal T4 de poste · 12 V/120 Ah' },
      { id: 't-n', nombre: 'T −', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'T4' }, polaridad: '-', v: 12, imax: 45, nota: 'Terminal T4 de poste · 12 V/120 Ah' },
    ],
  }),
  ficha({
    id: 'm-lfp', modelo: 'Batería LiFePO4 12.8 V · 100 Ah', marca: 'inventario', sigla: 'LFP 100 Ah', vista: 'bateria', rol: 'bateria', quimica: 'LiFePO4',
    puertos: [
      { id: 't-p', nombre: 'T +', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'M8' }, polaridad: '+', v: 12.8, imax: 45, nota: 'Terminal tipo perno M8 · 12.8 V/100 Ah' },
      { id: 't-n', nombre: 'T −', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'M8' }, polaridad: '-', v: 12.8, imax: 45, nota: 'Terminal tipo perno M8 · 12.8 V/100 Ah' },
    ],
  }),
  ficha({
    id: 'm-inv', modelo: 'Inversor onda pura 450 W · 12 V → 110 Vca', marca: 'inventario', sigla: 'Inversor 450 W', vista: 'inversor', rol: 'inversor', potenciaW: 450,
    puertos: [
      { id: 'dc-p', nombre: 'DC +', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '+', v: 12, imax: 40, nota: 'Entrada 12 V · ~37.5 A a plena carga · fusible 50 A' },
      { id: 'dc-n', nombre: 'DC −', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '-', v: 12, imax: 40, nota: 'Entrada 12 V · cable mínimo 8 AWG / 10 mm²' },
      { id: 'ac', nombre: 'Salida 110 Vca', tipo: 'ac', conector: { familia: 'AC', tipo: 'toma-110' }, v: 110, imax: 5, nota: 'Salida 110 Vca · 450 W' },
    ],
  }),
  ficha({
    id: 'm-carg', modelo: 'Cargador plomo y litio 13.5 A · 12 V', marca: 'inventario', sigla: 'Cargador 13.5 A', vista: 'cargador', rol: 'cargador',
    puertos: [
      { id: 'ac', nombre: 'Entrada 110 Vca', tipo: 'ac', conector: { familia: 'AC', tipo: 'toma-110' }, v: 110, imax: 2, nota: 'Enchufar a red 110 Vca' },
      { id: 'out-p', nombre: 'OUT +', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '+', v: 12, imax: 13.5, quimicas: ['LiFePO4', 'AGM'], nota: '13.5 A · perfiles plomo y litio' },
      { id: 'out-n', nombre: 'OUT −', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '-', v: 12, imax: 13.5, quimicas: ['LiFePO4', 'AGM'], nota: '13.5 A · perfiles plomo y litio' },
    ],
  }),
  ficha({
    id: 'm-router', modelo: 'Router de red / equipo 110 Vca', marca: 'inventario', sigla: 'Router / carga 110 V', vista: 'router', rol: 'carga',
    puertos: [
      { id: 'ac', nombre: 'Alimentación 110 Vca', tipo: 'ac', conector: { familia: 'AC', tipo: 'toma-110' }, v: 110, imax: 0.5, nota: 'Carga de ejemplo (red activa del inventario)' },
    ],
  }),
];

export const DEVICES = [
  { id: 'd-panel', modeloId: 'm-panel' }, { id: 'd-mppt', modeloId: 'm-mppt' },
  { id: 'd-agm', modeloId: 'm-agm' }, { id: 'd-lfp', modeloId: 'm-lfp' },
  { id: 'd-inv', modeloId: 'm-inv' }, { id: 'd-router', modeloId: 'm-router' },
  { id: 'd-carg', modeloId: 'm-carg' },
];

const conexion = (id: string, desde: string, puertoDesde: string, hacia: string, puertoHacia: string) =>
  ({ id, desde, puertoDesde, hacia, puertoHacia });

export const CONNECTIONS_OK = [
  conexion('c1', 'd-panel', 'pv-p', 'd-mppt', 'pv-p'),
  conexion('c2', 'd-panel', 'pv-n', 'd-mppt', 'pv-n'),
  conexion('c3', 'd-mppt', 'bat-p', 'd-agm', 't-p'),
  conexion('c4', 'd-mppt', 'bat-n', 'd-agm', 't-n'),
  conexion('c5', 'd-agm', 't-p', 'd-inv', 'dc-p'),
  conexion('c6', 'd-agm', 't-n', 'd-inv', 'dc-n'),
  conexion('c7', 'd-inv', 'ac', 'd-router', 'ac'),
];

export const CONNECTIONS_ERR = [
  conexion('e1', 'd-lfp', 't-p', 'd-agm', 't-p'),
  conexion('e2', 'd-lfp', 't-n', 'd-agm', 't-n'),
];
