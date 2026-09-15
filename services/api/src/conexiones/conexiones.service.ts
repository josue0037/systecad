import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateConexionDto } from './dto/create-conexion.dto';
import { UpdateConexionDto } from './dto/update-conexion.dto';

const vivos: Prisma.ConexionInternaWhereInput = { deleted_at: null };

const CONEXION_INCLUDE = {
  instanciaOrigen: { select: { id: true, numeroSerie: true } },
  instanciaDestino: { select: { id: true, numeroSerie: true } },
} satisfies Prisma.ConexionInternaInclude;

@Injectable()
export class ConexionesService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateConexionDto) {
    return this.prisma.conexionInterna.create({ data: dto });
  }

  findAll() {
    return this.prisma.conexionInterna.findMany({
      where: { ...vivos },
      orderBy: { created_at: 'desc' },
      include: CONEXION_INCLUDE,
    });
  }

  async findOne(id: string) {
    const item = await this.prisma.conexionInterna.findFirst({
      where: { id, ...vivos },
      include: CONEXION_INCLUDE,
    });
    if (!item) throw new NotFoundException('Conexión interna no encontrada');
    return item;
  }

  async update(id: string, dto: UpdateConexionDto) {
    await this.findOne(id);
    return this.prisma.conexionInterna.update({
      where: { id },
      data: dto,
      include: CONEXION_INCLUDE,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    // Soft delete: se conserva para sincronización offline (se replica el borrado)
    await this.prisma.conexionInterna.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return { eliminado: true };
  }
}