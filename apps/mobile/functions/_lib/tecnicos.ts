import { servidor } from './servidor.ts';
import type { TecnicoVerificado } from './servidor.ts';
import type { Entorno } from './tipos.ts';

export interface EstadoTecnico extends TecnicoVerificado {
  registrado: boolean;
  /** Versión de los términos que ya aceptó ('' si ninguna) */
  terminos: string;
}

/**
 * Quién es el correo de la sesión según la lista de técnicos del servidor
 * (tabla tecnico_beta; antes, la pestaña Tecnicos de la hoja). Si viene
 * `acepto`, el servidor anota esa versión de los términos.
 */
export async function estadoTecnico(env: Entorno, correo: string, acepto?: string, buscar: typeof fetch = fetch): Promise<EstadoTecnico> {
  const r = await servidor<{ registrado?: unknown; nombre?: unknown; validador?: unknown; terminos?: unknown }>(
    env, 'tecnicos/estado', acepto ? { correo, acepto } : { correo }, buscar);
  return {
    correo,
    registrado: r.registrado === true,
    nombre: typeof r.nombre === 'string' && r.nombre ? r.nombre.slice(0, 120) : correo,
    validador: r.validador === true,
    terminos: typeof r.terminos === 'string' ? r.terminos : '',
  };
}
