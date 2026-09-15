import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateCatalogoDto } from './dto/create-catalogo.dto';
import { UpdateCatalogoDto } from './dto/update-catalogo.dto';
import { ClasificacionDispositivo, TipoDispositivo } from '@compuzells/db';

const vivos: Prisma.CatalogoDispositivoWhereInput = { deleted_at: null };

export interface CatalogoFiltros {
  marca?: string;
  tipoDispositivo?: string;
  clasificacion?: string;
  buscar?: string;
}

@Injectable()
export class CatalogoService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateCatalogoDto) {
    return this.prisma.catalogoDispositivo.create({ data: dto });
  }

  findAll(filtros: CatalogoFiltros = {}) {
    return this.prisma.catalogoDispositivo.findMany({
      where: {
        ...vivos,
        ...(filtros.marca
          ? { marca: { contains: filtros.marca, mode: 'insensitive' } }
          : {}),
        ...(filtros.tipoDispositivo
          ? { tipoDispositivo: filtros.tipoDispositivo as TipoDispositivo }
          : {}),
        ...(filtros.clasificacion
          ? { clasificacion: filtros.clasificacion as ClasificacionDispositivo }
          : {}),
        ...(filtros.buscar
          ? { nombreModelo: { contains: filtros.buscar, mode: 'insensitive' } }
          : {}),
      },
      orderBy: { created_at: 'desc' },
    });
  }

  async findOne(id: string) {
    const item = await this.prisma.catalogoDispositivo.findFirst({
      where: { id, ...vivos },
    });
    if (!item) throw new NotFoundException('Dispositivo de catálogo no encontrado');
    return item;
  }

  async update(id: string, dto: UpdateCatalogoDto) {
    await this.findOne(id);
    return this.prisma.catalogoDispositivo.update({ where: { id }, data: dto });
  }

  async remove(id: string) {
    await this.findOne(id);
    // Soft delete: se conserva para sincronización offline (se replica el borrado)
    await this.prisma.catalogoDispositivo.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return { eliminado: true };
  }
}