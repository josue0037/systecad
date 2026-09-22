import type { LucideIcon } from 'lucide-react-native';
import { Cable, Network, Radio, Router, Server, Zap } from 'lucide-react-native';

export type IconoEquipoClave = 'router' | 'switch' | 'server' | 'antenna' | 'power' | 'cable';

export interface OpcionIconoEquipo {
  clave: IconoEquipoClave;
  nombre: string;
  Icono: LucideIcon;
}

export const ICONOS_EQUIPO: readonly OpcionIconoEquipo[] = [
  { clave: 'router', nombre: 'Router', Icono: Router },
  { clave: 'switch', nombre: 'Switch', Icono: Network },
  { clave: 'server', nombre: 'Servidor', Icono: Server },
  { clave: 'antenna', nombre: 'Antena', Icono: Radio },
  { clave: 'power', nombre: 'Energía', Icono: Zap },
  { clave: 'cable', nombre: 'Cable', Icono: Cable },
];

export function iconoEquipoPorClave(clave?: string | null): OpcionIconoEquipo {
  return ICONOS_EQUIPO.find((icono) => icono.clave === clave) ?? ICONOS_EQUIPO[0];
}

export function esUrlSvgPersonalizado(valor?: string | null): boolean {
  if (!valor) return false;
  try {
    const url = new URL(valor);
    return url.protocol === 'https:' && url.pathname.toLowerCase().endsWith('.svg');
  } catch {
    return false;
  }
}
