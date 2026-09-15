import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateReporteDto } from './dto/create-reporte.dto';
import { UpdateReporteDto } from './dto/update-reporte.dto';
import { EstadoReporte, TipoReporte } from '@compuzells/db';

const vivos: Prisma.ReporteWhereInput = { deleted_at: null };

const REPORTE_INCLUDE = {
  nodo: true,
  enlace: true,
  tecnico: { select: { id: true, nombre: true } },
  creadoPor: { select: { id: true, nombre: true } },
} satisfies Prisma.ReporteInclude;

export interface ReporteFiltros {
  estadoReporte?: string;
  tipoReporte?: string;
}

@Injectable()
export class ReportesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateReporteDto) {
    return this.prisma.reporte.create({
      data: dto,
      include: REPORTE_INCLUDE,
    });
  }

  findAll(filtros: ReporteFiltros = {}) {
    return this.prisma.reporte.findMany({
      where: {
        ...vivos,
        ...(filtros.estadoReporte
          ? { estadoReporte: filtros.estadoReporte as EstadoReporte }
          : {}),
        ...(filtros.tipoReporte
          ? { tipoReporte: filtros.tipoReporte as TipoReporte }
          : {}),
      },
      orderBy: { created_at: 'desc' },
      include: REPORTE_INCLUDE,
    });
  }

  async findOne(id: string) {
    const item = await this.prisma.reporte.findFirst({
      where: { id, ...vivos },
      include: REPORTE_INCLUDE,
    });
    if (!item) throw new NotFoundException('Reporte no encontrado');
    return item;
  }

  async update(id: string, dto: UpdateReporteDto) {
    await this.findOne(id);
    return this.prisma.reporte.update({
      where: { id },
      data: dto,
      include: REPORTE_INCLUDE,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    // Soft delete: se conserva para sincronización offline (se replica el borrado)
    await this.prisma.reporte.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return { eliminado: true };
  }
}