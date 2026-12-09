import {
  BadRequestException,
  createParamDecorator,
  ExecutionContext,
} from '@nestjs/common';
import type { Request } from 'express';

/**
 * Quién hace la petición. Lo pone la función de Cloudflare a partir de la
 * sesión de Google y de la pestaña Tecnicos (nombre y si es validador); solo
 * se confía porque la petición ya pasó ClaveBetaGuard.
 */
export interface TecnicoBeta {
  correo: string;
  nombre: string;
  validador: boolean;
}

export function leerTecnico(headers: Request['headers']): TecnicoBeta {
  const uno = (k: string) => {
    const v = headers[k];
    return (Array.isArray(v) ? v[0] : v)?.trim() ?? '';
  };
  const correo = uno('x-systecad-correo').toLowerCase();
  if (!/^[^@\s]+@[^@\s]+$/.test(correo) || correo.length > 254)
    throw new BadRequestException({ ok: false, error: 'falta el técnico' });
  let nombre = correo;
  try {
    nombre =
      decodeURIComponent(uno('x-systecad-nombre')).slice(0, 120) || correo;
  } catch {
    /* nombre mal codificado: se usa el correo */
  }
  return { correo, nombre, validador: uno('x-systecad-validador') === '1' };
}

export const Tecnico = createParamDecorator(
  (_: unknown, ctx: ExecutionContext): TecnicoBeta =>
    leerTecnico(ctx.switchToHttp().getRequest<Request>().headers),
);
