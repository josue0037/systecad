import type { ConexionDiagrama, DispositivoDiagrama } from '../reglas/magnitudes';

/** Fichas que forman la cadena solar mínima: panel → controlador → batería. */
export const SLUGS_CADENA_SOLAR = [
  'panel-longi-hi-mo-x10-540w', 'mppt-40a-voc100-xtra4210n', 'bateria-agm-12v-100ah-pl100d12v2',
] as const;

export const PANEL_SOLAR = 'sol-panel';
export const CONTROLADOR_SOLAR = 'sol-mppt';
export const BATERIA_SOLAR = 'sol-bat';

const cable = (desde: string, puertoDesde: string, hacia: string, puertoHacia: string): ConexionDiagrama =>
  ({ id: `${desde}.${puertoDesde}`, desde, puertoDesde, hacia, puertoHacia });

/**
 * Sistema solar completo de 12 V: el panel carga la batería a través del
 * controlador. Una batería solo sostiene cargas si algo así la recarga, por
 * eso los escenarios de prueba parten de aquí y no de una batería suelta.
 */
export function cadenaSolar(): { equipos: DispositivoDiagrama[]; cables: ConexionDiagrama[] } {
  return {
    equipos: [
      { id: PANEL_SOLAR, modeloId: SLUGS_CADENA_SOLAR[0] },
      { id: CONTROLADOR_SOLAR, modeloId: SLUGS_CADENA_SOLAR[1] },
      { id: BATERIA_SOLAR, modeloId: SLUGS_CADENA_SOLAR[2] },
    ],
    cables: [
      cable(PANEL_SOLAR, 'pv-p', CONTROLADOR_SOLAR, 'pv-p'), cable(PANEL_SOLAR, 'pv-n', CONTROLADOR_SOLAR, 'pv-n'),
      cable(CONTROLADOR_SOLAR, 'bat-p', BATERIA_SOLAR, 't-p'), cable(CONTROLADOR_SOLAR, 'bat-n', BATERIA_SOLAR, 't-n'),
    ],
  };
}
