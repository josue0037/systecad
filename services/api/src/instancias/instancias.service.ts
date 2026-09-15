import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateInstanciaDto } from './dto/create-instancia.dto';
import { UpdateInstanciaDto } from './dto/update-instancia.dto';

const vivos: Prisma.InstanciaDispositivoWhereInput = { deleted_at: null };

const INSTANCIA_INCLUDE = {
  catalogo: true,
  nodo: { select: { id: true, nombreNodo: true } },
} satisfies Prisma.InstanciaDispositivoInclude;

@Injectable()
export class InstanciasService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateInstanciaDto) {
    return this.prisma.instanciaDispositivo.create({ data: dto });
  }

  findAll() {
    return this.prisma.instanciaDispositivo.findMany({
      where: { ...vivos },
      orderBy: { created_at: 'desc' },
      include: INSTANCIA_INCLUDE,
    });
  }

  async findOne(id: string) {
    const item = await this.prisma.instanciaDispositivo.findFirst({
      where: { id, ...vivos },
      include: INSTANCIA_INCLUDE,
    });
    if (!item) throw new NotFoundException('Instancia no encontrada');
    return item;
  }

  async update(id: string, dto: UpdateInstanciaDto) {
    await this.findOne(id);
    return this.prisma.instanciaDispositivo.update({
      where: { id },
      data: dto,
      include: INSTANCIA_INCLUDE,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    // Soft delete: se conserva para sincronización offline (se replica el borrado)
    await this.prisma.instanciaDispositivo.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return { eliminado: true };
  }
}