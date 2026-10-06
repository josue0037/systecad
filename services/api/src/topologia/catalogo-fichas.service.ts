import { BadRequestException, ConflictException, Injectable, NotFoundException } from '@nestjs/common';
import { EstadoFicha, Prisma, Role } from '@compuzells/db';
import { FichaModeloSchema } from '@compuzells/core';
import type { AuthUser } from '../auth/jwt.strategy';
import { PrismaService } from '../prisma/prisma.service';

@Injectable()
export class CatalogoFichasService {
  constructor(private readonly prisma: PrismaService) {}

  async verLote(modelos: string, usuario: AuthUser) {
    const ids = [...new Set(modelos.split(',').map(id => id.trim()).filter(Boolean))];
    if (ids.length > 100) throw new BadRequestException('Consulta hasta 100 modelos por lote');
    if (!ids.length) return {};
    const filas = await this.prisma.modeloCatalogoGeneral.findMany({ where: { id: { in: ids } } });
    const fichas: Record<string, ReturnType<typeof FichaModeloSchema.parse>> = {};
    for (const fila of filas) {
      if (usuario.rol === Role.TECNICO_CAMPO && fila.fichaEstado !== EstadoFicha.VALIDADA) continue;
      const parse = FichaModeloSchema.safeParse(fila.ficha);
      if (parse.success) fichas[fila.id] = parse.data;
    }
    return fichas;
  }

  private async modelo(id: string) {
    const modelo = await this.prisma.modeloCatalogoGeneral.findUnique({ where: { id } });
    if (!modelo) throw new NotFoundException('Modelo no encontrado');
    return modelo;
  }

  async ver(id: string, usuario: AuthUser) {
    const modelo = await this.modelo(id);
    const visible = usuario.rol !== Role.TECNICO_CAMPO || modelo.fichaEstado === EstadoFicha.VALIDADA;
    const validador = visible && modelo.validadoPorId
      ? await this.prisma.usuario.findUnique({ where: { id: modelo.validadoPorId }, select: { nombre: true, email: true } })
      : null;
    return {
      modeloId: id,
      ficha: visible ? modelo.ficha : null,
      fichaEstado: visible ? modelo.fichaEstado : EstadoFicha.EN_REVISION,
      fichaVersion: modelo.fichaVersion,
      validadoPor: validador,
      validadoEn: visible ? modelo.validadoEn : null,
      motivoRechazo: visible ? modelo.motivoRechazo : null,
    };
  }

  async guardar(id: string, cuerpo: unknown, usuario: AuthUser) {
    const actual = await this.modelo(id);
    if (!actual.slug) throw new BadRequestException('El modelo necesita un slug antes de guardar su ficha');
    const entrada = cuerpo && typeof cuerpo === 'object' && !Array.isArray(cuerpo)
      ? { ...cuerpo, id: (cuerpo as { id?: unknown }).id || actual.slug } : cuerpo;
    const parse = FichaModeloSchema.safeParse(entrada);
    if (!parse.success) throw new BadRequestException({
      message: 'La ficha tiene errores de formato',
      errores: parse.error.issues.map(issue => `${issue.path.join('.') || 'ficha'}: ${issue.message}`),
    });
    if (parse.data.id !== actual.slug) throw new BadRequestException('La ficha es de otro modelo');
    const guardado = await this.prisma.modeloCatalogoGeneral.updateMany({
      where: { id, fichaVersion: actual.fichaVersion },
      data: {
        ficha: parse.data as unknown as Prisma.InputJsonValue,
        fichaVersion: { increment: 1 },
        fichaEstado: EstadoFicha.BORRADOR,
        fichaEditadaPorId: usuario.id,
        validadoPorId: null,
        validadoEn: null,
        motivoRechazo: null,
      },
    });
    if (!guardado.count) throw new ConflictException('La ficha cambió mientras la editabas. Vuelve a cargarla.');
    return this.ver(id, usuario);
  }

  async enviarRevision(id: string, usuario: AuthUser) {
    const actual = await this.modelo(id);
    if (actual.fichaEstado !== EstadoFicha.BORRADOR || !actual.ficha)
      throw new ConflictException('Solo una ficha borrador con contenido puede enviarse a revisión.');
    const cambiado = await this.prisma.modeloCatalogoGeneral.updateMany({
      where: { id, fichaEstado: EstadoFicha.BORRADOR, fichaVersion: actual.fichaVersion },
      data: { fichaEstado: EstadoFicha.EN_REVISION, motivoRechazo: null },
    });
    if (!cambiado.count) throw new ConflictException('La ficha cambió mientras se enviaba a revisión.');
    return this.ver(id, usuario);
  }

  async validar(id: string, usuario: AuthUser) {
    const actual = await this.modelo(id);
    if (actual.fichaEstado !== EstadoFicha.EN_REVISION || !actual.ficha)
      throw new ConflictException('Solo una ficha en revisión puede validarse.');
    if (actual.fichaEditadaPorId === usuario.id)
      throw new ConflictException('La ficha debe validarla un técnico distinto de quien la editó.');
    const parse = FichaModeloSchema.safeParse(actual.ficha);
    if (!parse.success) throw new ConflictException('La ficha guardada ya no cumple el formato; vuelve a editarla.');
    const fecha = new Date();
    const ficha = { ...parse.data, fidelidad: { ...parse.data.fidelidad, validadoPor: usuario.email, fecha: fecha.toISOString() } };
    const cambiado = await this.prisma.modeloCatalogoGeneral.updateMany({
      where: { id, fichaEstado: EstadoFicha.EN_REVISION, fichaVersion: actual.fichaVersion },
      data: {
        ficha: ficha as unknown as Prisma.InputJsonValue,
        fichaEstado: EstadoFicha.VALIDADA,
        validadoPorId: usuario.id,
        validadoEn: fecha,
        motivoRechazo: null,
      },
    });
    if (!cambiado.count) throw new ConflictException('La ficha cambió mientras se validaba.');
    return this.ver(id, usuario);
  }

  async rechazar(id: string, motivo: string, usuario: AuthUser) {
    if (!motivo.trim()) throw new BadRequestException('Escribe el motivo del rechazo.');
    const actual = await this.modelo(id);
    if (actual.fichaEstado !== EstadoFicha.EN_REVISION)
      throw new ConflictException('Solo una ficha en revisión puede rechazarse.');
    const cambiado = await this.prisma.modeloCatalogoGeneral.updateMany({
      where: { id, fichaEstado: EstadoFicha.EN_REVISION, fichaVersion: actual.fichaVersion },
      data: { fichaEstado: EstadoFicha.BORRADOR, motivoRechazo: motivo.trim(), validadoPorId: null, validadoEn: null },
    });
    if (!cambiado.count) throw new ConflictException('La ficha cambió mientras se rechazaba.');
    return this.ver(id, usuario);
  }
}
