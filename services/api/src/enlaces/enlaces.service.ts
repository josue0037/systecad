import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEnlaceDto } from './dto/create-enlace.dto';
import { UpdateEnlaceDto } from './dto/update-enlace.dto';
import { toJson } from '../common/helpers';

const vivos: Prisma.EnlaceInternodoWhereInput = { deleted_at: null };

const ENLACE_INCLUDE = {
  nodoOrigen: { select: { id: true, nombreNodo: true } },
  nodoDestino: { select: { id: true, nombreNodo: true } },
} satisfies Prisma.EnlaceInternodoInclude;

@Injectable()
export class EnlacesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateEnlaceDto) {
    return this.prisma.enlaceInternodo.create({ data: dto }).then(toJson);
  }

  findAll() {
    return this.prisma.enlaceInternodo
      .findMany({
        where: { ...vivos },
        orderBy: { created_at: 'desc' },
        include: ENLACE_INCLUDE,
      })
      .then((items) => items.map(toJson));
  }

  async findOne(id: string) {
    const item = await this.prisma.enlaceInternodo.findFirst({
      where: { id, ...vivos },
      include: ENLACE_INCLUDE,
    });
    if (!item) throw new NotFoundException('Enlace no encontrado');
    return toJson(item);
  }

  async update(id: string, dto: UpdateEnlaceDto) {
    await this.findOne(id);
    return this.prisma.enlaceInternodo
      .update({ where: { id }, data: dto, include: ENLACE_INCLUDE })
      .then(toJson);
  }

  async remove(id: string) {
    await this.findOne(id);
    // Soft delete: se conserva para sincronización offline (se replica el borrado)
    await this.prisma.enlaceInternodo.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return { eliminado: true };
  }
}