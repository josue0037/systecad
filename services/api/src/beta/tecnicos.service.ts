import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';

/** AAAA-MM-DD: la versión vigente de los términos vive en la función de Cloudflare (TERMINOS_VERSION). */
const VERSION_TERMINOS = /^\d{4}-\d{2}-\d{2}$/;

export interface EstadoTecnico {
  ok: true;
  registrado: boolean;
  nombre: string;
  validador: boolean;
  /** Versión de los términos que ya aceptó ('' si ninguna) */
  terminos: string;
}

/**
 * La lista de acceso de la beta (antes, la pestaña Tecnicos de la hoja).
 * La función de Cloudflare pregunta aquí en cada petición quién es el correo
 * de la sesión; si no está, no entra.
 */
@Injectable()
export class TecnicosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Nombre, permiso de validador y términos aceptados del correo. Si viene
   * `acepto` (la versión de los términos que marcó al entrar), se anota.
   */
  async estado(correo: string, acepto?: string): Promise<EstadoTecnico> {
    const c = correo.trim().toLowerCase();
    let t = await this.prisma.tecnicoBeta.findUnique({ where: { correo: c } });
    if (!t) {
      return {
        ok: true,
        registrado: false,
        nombre: c,
        validador: false,
        terminos: '',
      };
    }
    if (acepto && VERSION_TERMINOS.test(acepto) && t.terminos !== acepto) {
      t = await this.prisma.tecnicoBeta.update({
        where: { correo: c },
        data: { terminos: acepto, terminosFecha: new Date() },
      });
    }
    return {
      ok: true,
      registrado: true,
      nombre: t.nombre.trim() || c,
      validador: t.validador,
      terminos: t.terminos ?? '',
    };
  }
}
