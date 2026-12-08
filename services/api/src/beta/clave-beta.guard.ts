import {
  CanActivate,
  ExecutionContext,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { timingSafeEqual } from 'node:crypto';
import type { Request } from 'express';

/**
 * Las rutas /api/beta solo las llaman la función de Cloudflare (que ya revisó
 * la sesión de Google del técnico) y la acción de GitHub. Ambas mandan
 * `Authorization: Bearer <BETA_CLAVE>`; sin la clave, 401.
 */
export function claveValida(
  recibida: string | undefined,
  guardada: string | undefined,
): boolean {
  if (!guardada || guardada.length < 32 || !recibida) return false;
  const a = Buffer.from(recibida);
  const b = Buffer.from(guardada);
  return a.length === b.length && timingSafeEqual(a, b);
}

@Injectable()
export class ClaveBetaGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const req = context.switchToHttp().getRequest<Request>();
    const encabezado = req.headers.authorization ?? '';
    const recibida = encabezado.startsWith('Bearer ')
      ? encabezado.slice(7).trim()
      : undefined;
    if (!claveValida(recibida, process.env.BETA_CLAVE?.trim()))
      throw new UnauthorizedException({ ok: false, error: 'clave' });
    return true;
  }
}
