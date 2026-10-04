import type { FichaModelo } from '../ficha';

export const FICHA_TRACER4210AN: FichaModelo = {
  id: 'tracer-4210an',
  modelo: 'Tracer 4210AN',
  marca: 'EPEVER',
  sigla: '40A',
  vista: 'controlador-mppt',
  rol: 'controlador-mppt',
  fidelidad: { fuente: 'Manual EPEVER Tracer-AN v2.6' },
  frente: {
    pantalla: true,
    leds: [
      { id: 'pv', nombre: 'PV', colores: ['verde'] },
      { id: 'bat', nombre: 'Batería', colores: ['verde'] },
      { id: 'load', nombre: 'Carga', colores: ['verde'] },
    ],
    botones: ['◀', '▶', 'SET', 'ESC'],
  },
  puertos: [
    { id: 'pv-p', nombre: 'PV +', tipo: 'FV', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '+', vmax: 100, imax: 40 },
    { id: 'pv-n', nombre: 'PV −', tipo: 'FV', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '-', vmax: 100, imax: 40 },
    { id: 'bat-p', nombre: 'BAT +', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '+', v: [12, 24], imax: 40 },
    { id: 'bat-n', nombre: 'BAT −', tipo: 'bateria', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '-', v: [12, 24], imax: 40 },
    { id: 'out-p', nombre: 'LOAD +', tipo: 'carga-cd', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '+', v: [12, 24], imax: 40 },
    { id: 'out-n', nombre: 'LOAD −', tipo: 'carga-cd', conector: { familia: 'TERMINAL', tipo: 'borne' }, polaridad: '-', v: [12, 24], imax: 40 },
    { id: 'rs485', nombre: 'RS485', tipo: 'datos', conector: { familia: 'RJ45' }, protocolo: 'Modbus' },
    { id: 'temp', nombre: 'RTS', tipo: 'datos', conector: { familia: 'TERMINAL', tipo: 'sensor-2pin' }, nota: 'Sensor de temperatura RTS' },
  ],
  estados: [
    { si: { magnitud: 'vocEntrada', op: '>', valor: 100 }, entonces: { alarma: { nivel: 'BLOQUEO', mensaje: 'Sobrevoltaje FV: el arreglo supera 100 V Voc' } } },
    { si: { conectado: 'bat-p' }, entonces: { pantalla: '{voltajeBateria} V' } },
  ],
};
