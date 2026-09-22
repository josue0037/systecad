import { BadRequestException } from '@nestjs/common';

export type EstadoTopologia = 'OPERATIVO' | 'MANTENIMIENTO' | 'FALLA';


export function calcularEstadoDiagrama(
  estados: string[],
  override?: EstadoTopologia | null,
): EstadoTopologia {
  if (estados.includes('FALLA')) return 'FALLA';
  if (override) return override;
  return estados.includes('MANTENIMIENTO') ? 'MANTENIMIENTO' : 'OPERATIVO';
}

export function validarPadresDispositivo(input: {
  edificioId?: string | null;
  contenedorId?: string | null;
}) {
  if (input.edificioId && input.contenedorId) {
    throw new BadRequestException('Un dispositivo solo puede tener un solo padre');
  }
}

export function validarConexion(puertoOrigenId: string, puertoDestinoId: string) {
  if (puertoOrigenId === puertoDestinoId) {
    throw new BadRequestException('Los puertos de una conexión deben ser distintos');
  }
}
