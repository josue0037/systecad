import type { FichaModelo } from '../ficha';

export type Nivel = 'OK' | 'AVISO' | 'BLOQUEO';
export type Polaridad = '+' | '-';
export type Sentido = 'entrada' | 'salida' | 'bidireccional';
export type ModoPoe = 'pasivo-24' | 'pasivo-48' | 'pasivo-56' | 'af' | 'at' | 'bt';
export type Rol = 'panel-fv' | 'controlador-mppt' | 'bateria' | 'inversor' | 'cargador' | 'carga'
  | 'radio' | 'router' | 'switch' | 'inyector-poe' | 'antena' | 'fibra' | 'infraestructura'
  | 'linea-ca' | 'linea-cd' | 'toma' | 'eliminador' | 'inyector-fuente' | 'convertidor-cd';
export type Quimica = 'AGM' | 'GEL' | 'LiFePO4';

export interface Conector {
  familia: 'MC4' | 'TERMINAL' | 'AC' | 'RJ45' | 'DC-JACK' | 'SFP' | 'SC' | 'LC' | 'RP-SMA' | 'N' | 'USB' | 'FUSION';
  genero?: 'macho' | 'hembra';
  tipo?: string;
}

export interface Hallazgo {
  nivel: Exclude<Nivel, 'OK'>;
  codigo: string;
  mensaje: string;
  sugerencia: string;
}

export interface Resultado {
  nivel: Nivel;
  hallazgos: Hallazgo[];
}

export interface ContextoPuerto {
  modelo: FichaModelo;
  puerto: FichaModelo['puertos'][number];
  equipoId?: string;
  ajustes?: Record<string, string>;
}
