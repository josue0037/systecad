import { BadRequestException, Injectable, NotFoundException, ServiceUnavailableException } from '@nestjs/common';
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

  /** Genera una URL firmada para subir una foto directamente a Supabase Storage.
   * El token de servicio nunca se expone al cliente móvil/web. */
  async crearUrlCarga(nombreArchivo: string, contentType: string) {
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.SUPABASE_MEDIA_BUCKET ?? 'compuzells-media';
    if (!url || !key) {
      throw new ServiceUnavailableException('Supabase Storage no está configurado');
    }
    if (!contentType.startsWith('image/')) {
      throw new BadRequestException('Solo se permiten archivos de imagen');
    }
    const limpio = nombreArchivo.replace(/[^a-zA-Z0-9._-]/g, '_');
    const path = `imagenes/${Date.now()}-${limpio}`;
    const response = await fetch(
      `${url}/storage/v1/object/upload/sign/${encodeURIComponent(bucket)}/${encodeURIComponent(path)}`,
      {
        method: 'POST',
        headers: { Authorization: `Bearer ${key}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({}),
      },
    );
    if (!response.ok) {
      throw new ServiceUnavailableException('No se pudo preparar la carga de la foto');
    }
    const data = await response.json() as { url?: string };
    if (!data.url) throw new ServiceUnavailableException('Supabase no devolvió una URL de carga');
    return {
      path,
      uploadUrl: `${url}/storage/v1${data.url}`,
      publicUrl: `${url}/storage/v1/object/public/${bucket}/${path}`,
    };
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
    const doc = await this.findOne(id);

    // Limpieza física en Supabase Storage antes de borrar el registro en BD
    const url = process.env.SUPABASE_URL;
    const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
    const bucket = process.env.SUPABASE_MEDIA_BUCKET ?? 'compuzells-media';

    if (url && key && doc.urlArchivo) {
      try {
        await fetch(
          `${url}/storage/v1/object/${encodeURIComponent(bucket)}/${encodeURIComponent(doc.urlArchivo)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${key}` },
          }
        );
      } catch (e) {
        console.error(`Error eliminando archivo ${doc.urlArchivo} de Storage:`, e);
        // No bloqueamos la eliminación de la BD si el archivo ya no existe o falla el storage
      }
    }

    await this.prisma.documento.delete({ where: { id } });
    return { eliminado: true };
  }

}
