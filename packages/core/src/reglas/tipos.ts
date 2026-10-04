import type { FichaModelo } from '../ficha';

export type Nivel = 'OK' | 'AVISO' | 'BLOQUEO';
export type Polaridad = '+' | '-';
export type Rol = 'panel-fv' | 'controlador-mppt' | 'bateria' | 'inversor' | 'cargador' | 'carga';
export type Quimica = 'AGM' | 'GEL' | 'LiFePO4';

export interface Conector {
  familia: 'MC4' | 'TERMINAL' | 'AC' | 'RJ45';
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
}
