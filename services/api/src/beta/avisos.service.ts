import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { NodosService } from './nodos.service';
import type { TecnicoBeta } from './tecnico.decorator';

export const TIPOS_AVISO = ['reporte', 'observacion'] as const;
export const MOTIVOS = [
  'roto',
  'fuera-de-lugar',
  'distinto-a-foto',
  'otro',
] as const;
export const OBJETIVOS = ['equipo', 'contenedor', 'edificio', 'cable'] as const;
export const MAXIMO_FOTOS = 4;
/** La app comprime hasta ~560 KB (750 000 caracteres en base64). */
export const MAXIMO_FOTO_BYTES = 600_000;
/** Lo descartado se borra (con sus fotos) a los 90 días. */
export const DIAS_DESCARTADO = 90;

export interface NuevoAviso {
  version: number;
  tipo: (typeof TIPOS_AVISO)[number];
  motivo?: (typeof MOTIVOS)[number];
  objetivoTipo?: (typeof OBJETIVOS)[number];
  objetivoId?: string;
  objetivoNombre?: string;
  texto: string;
  fotos: string[];
}

const MIMES = ['image/jpeg', 'image/png', 'image/webp'];

/** data:image/jpeg;base64,... → bytes. Revisa también la firma del archivo, no solo lo que dice el texto. */
export function leerFoto(
  uri: string,
  maximo = MAXIMO_FOTO_BYTES,
): { mime: string; datos: Buffer } {
  const m = /^data:(image\/(?:jpeg|png|webp));base64,([A-Za-z0-9+/=\s]+)$/.exec(
    uri,
  );
  if (!m || !MIMES.includes(m[1]))
    throw new BadRequestException({
      ok: false,
      error: 'Las fotos deben ser JPG, PNG o WebP.',
    });
  const datos = Buffer.from(m[2], 'base64');
  if (datos.length > maximo)
    throw new BadRequestException({
      ok: false,
      error: 'Una foto pesa demasiado.',
    });
  const firma: Record<string, (b: Buffer) => boolean> = {
    'image/jpeg': (b) => b[0] === 0xff && b[1] === 0xd8,
    'image/png': (b) => b.subarray(0, 4).toString('hex') === '89504e47',
    'image/webp': (b) =>
      b.subarray(0, 4).toString() === 'RIFF' &&
      b.subarray(8, 12).toString() === 'WEBP',
  };
  if (datos.length < 12 || !firma[m[1]](datos))
    throw new BadRequestException({
      ok: false,
      error: 'Una foto no es una imagen válida.',
    });
  return { mime: m[1], datos };
}

@Injectable()
export class AvisosService {
  private ultimaLimpieza = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly nodos: NodosService,
  ) {}

  /** Borra lo descartado hace más de 90 días; corre como mucho una vez por hora. */
  async limpiar(ahora = Date.now()) {
    if (ahora - this.ultimaLimpieza < 3_600_000) return 0;
    this.ultimaLimpieza = ahora;
    const limite = new Date(ahora - DIAS_DESCARTADO * 86_400_000);
    const r = await this.prisma.avisoNodo.deleteMany({
      where: { descartado: { lt: limite } },
    });
    return r.count;
  }

  async listar(t: TecnicoBeta, nodoId: string) {
    await this.nodos.nodo(t, nodoId);
    await this.limpiar();
    const avisos = await this.prisma.avisoNodo.findMany({
      where: { nodoId, descartado: null },
      orderBy: { fecha: 'desc' },
      include: {
        fotos: { select: { id: true }, orderBy: { orden: 'asc' } },
      },
    });
    return {
      ok: true,
      avisos: avisos.map((a) => ({
        id: a.id,
        version: a.version,
        tipo: a.tipo,
        motivo: a.motivo,
        objetivoTipo: a.objetivoTipo,
        objetivoId: a.objetivoId,
        objetivoNombre: a.objetivoNombre,
        texto: a.texto,
        autorNombre: a.autorNombre,
        fecha: a.fecha.toISOString(),
        fotos: a.fotos.map((f) => f.id),
        puedeDescartar: t.validador || a.autorCorreo === t.correo,
      })),
    };
  }

  async crear(t: TecnicoBeta, nodoId: string, d: NuevoAviso) {
    const n = await this.nodos.nodo(t, nodoId);
    if (d.version < 1 || d.version > n.versionActual)
      throw new BadRequestException({
        ok: false,
        error: 'Esa versión del nodo no existe.',
      });
    if (d.tipo === 'reporte' && !d.motivo)
      throw new BadRequestException({
        ok: false,
        error:
          'Elige qué pasa: roto, fuera de lugar, distinto a la foto u otro.',
      });
    if (d.tipo === 'reporte' && d.fotos.length === 0)
      throw new BadRequestException({
        ok: false,
        error: 'Un reporte necesita al menos una foto.',
      });
    if (d.fotos.length > MAXIMO_FOTOS)
      throw new BadRequestException({
        ok: false,
        error: `Máximo ${MAXIMO_FOTOS} fotos.`,
      });
    if (!!d.objetivoTipo !== !!d.objetivoId)
      throw new BadRequestException({
        ok: false,
        error: 'Falta a qué parte del nodo se refiere.',
      });
    const fotos = d.fotos.map((f) => leerFoto(f));
    const aviso = await this.prisma.avisoNodo.create({
      data: {
        nodoId,
        version: d.version,
        tipo: d.tipo,
        motivo: d.tipo === 'reporte' ? d.motivo : null,
        objetivoTipo: d.objetivoTipo ?? null,
        objetivoId: d.objetivoId ?? null,
        objetivoNombre: d.objetivoNombre?.trim() || null,
        texto: d.texto.trim(),
        autorCorreo: t.correo,
        autorNombre: t.nombre,
        fotos: {
          create: fotos.map((f, orden) => ({
            orden,
            mime: f.mime,
            bytes: f.datos.length,
            datos: new Uint8Array(f.datos),
          })),
        },
      },
      select: { id: true },
    });
    return { ok: true, id: aviso.id };
  }

  async descartar(t: TecnicoBeta, nodoId: string, avisoId: string) {
    await this.nodos.nodo(t, nodoId);
    const a = /^[0-9a-f-]{36}$/i.test(avisoId)
      ? await this.prisma.avisoNodo.findFirst({
          where: { id: avisoId, nodoId },
        })
      : null;
    if (!a)
      throw new NotFoundException({ ok: false, error: 'No existe ese aviso.' });
    if (!t.validador && a.autorCorreo !== t.correo)
      throw new ForbiddenException({
        ok: false,
        error: 'Solo quien lo publicó o un validador puede descartarlo.',
      });
    if (!a.descartado)
      await this.prisma.avisoNodo.update({
        where: { id: a.id },
        data: {
          descartado: new Date(),
          descartadoPor: t.correo,
          descartadoNombre: t.nombre,
        },
      });
    return { ok: true };
  }

  async foto(t: TecnicoBeta, id: string) {
    const f = /^[0-9a-f-]{36}$/i.test(id)
      ? await this.prisma.fotoBeta.findUnique({
          where: { id },
          include: {
            aviso: { select: { nodoId: true } },
            propuesta: {
              select: { nodoId: true, autorCorreo: true, estado: true },
            },
          },
        })
      : null;
    const nodoId = f?.aviso?.nodoId ?? f?.propuesta?.nodoId;
    // la foto de una propuesta pendiente o rechazada solo la ven su autor y los validadores
    const p = f?.propuesta;
    const oculta =
      !!p &&
      !t.validador &&
      p.autorCorreo !== t.correo &&
      p.estado !== 'aprobada';
    if (!f || !nodoId || oculta)
      throw new NotFoundException({ ok: false, error: 'No existe esa foto.' });
    await this.nodos.nodo(t, nodoId);
    return {
      ok: true,
      uri: `data:${f.mime};base64,${Buffer.from(f.datos).toString('base64')}`,
    };
  }
}
