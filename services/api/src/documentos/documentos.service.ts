import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateDocumentoDto } from './dto/create-documento.dto';
import { UpdateDocumentoDto } from './dto/update-documento.dto';

// NOTA: el modelo Documento no tiene columna `deleted_at` en el esquema,
// por lo que no aplica soft delete: se elimina físicamente y se ordena por fechaSubida.
const DOCUMENTO_INCLUDE = {
  nodo: { select: { id: true, nombreNodo: true } },
  subidoPor: { select: { id: true, nombre: true } },
} satisfies Prisma.DocumentoInclude;

@Injectable()
export class DocumentosService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateDocumentoDto) {
    return this.prisma.documento.create({ data: dto });
  }

  findAll() {
    return this.prisma.documento.findMany({
      orderBy: { fechaSubida: 'desc' },
      include: DOCUMENTO_INCLUDE,
    });
  }

  async findOne(id: string) {
    const item = await this.prisma.documento.findFirst({
      where: { id },
      include: DOCUMENTO_INCLUDE,
    });
    if (!item) throw new NotFoundException('Documento no encontrado');
    return item;
  }

  async update(id: string, dto: UpdateDocumentoDto) {
    await this.findOne(id);
    return this.prisma.documento.update({
      where: { id },
      data: dto,
      include: DOCUMENTO_INCLUDE,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    // Sin columna deleted_at: eliminación física
    await this.prisma.documento.delete({ where: { id } });
    return { eliminado: true };
  }
}