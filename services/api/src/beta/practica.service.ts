import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { leerFoto } from './avisos.service';
import type { TecnicoBeta } from './tecnico.decorator';

/** La topología común pesa lo que el técnico ponga; el mismo tope que tenía la hoja. */
export const MAXIMO_TOPOLOGIA = 5 * 1024 * 1024;
/** Una foto del lienzo de Práctica, ya comprimida en el navegador. */
export const MAXIMO_FOTO_PRACTICA = 750 * 1024;
/** Una foto que ya nadie usa en la topología se borra pasados estos días (por si la deshacen). */
export const DIAS_FOTO_SUELTA = 7;

const ID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** De las fotos dadas, cuáles ya no aparecen en el texto de la topología. */
export function fotosSueltas(datos: string, ids: string[]): string[] {
  return ids.filter((id) => !datos.includes(id));
}

/**
 * El lienzo común de Práctica (antes, la pestaña "Topologia beta" y una
 * carpeta de Drive). Una sola topología para todos los técnicos con revisión
 * optimista: guardar sobre una revisión vieja responde conflicto con quién y
 * cuándo guardó, y la app ofrece cargar lo del equipo o publicar lo local.
 */
@Injectable()
export class PracticaService {
  constructor(private readonly prisma: PrismaService) {}

  async leer() {
    const t = await this.prisma.topologiaPractica.findUnique({
      where: { id: 1 },
    });
    if (!t)
      return {
        ok: true,
        revision: 0,
        topologia: null,
        autor: '',
        actualizado: '',
      };
    return {
      ok: true,
      revision: t.revision,
      topologia: JSON.parse(t.datos) as unknown,
      autor: t.autorNombre,
      actualizado: t.actualizado.toISOString(),
    };
  }

  async guardar(t: TecnicoBeta, revision: number, topologia: unknown) {
    if (
      !Number.isSafeInteger(revision) ||
      revision < 0 ||
      !topologia ||
      typeof topologia !== 'object' ||
      Array.isArray(topologia)
    )
      throw new BadRequestException({
        ok: false,
        error: 'La topología o su revisión no son válidas.',
      });
    const datos = JSON.stringify(topologia);
    if (datos.length > MAXIMO_TOPOLOGIA)
      throw new BadRequestException({
        ok: false,
        error: 'La topología excede el tamaño permitido.',
      });
    const ahora = new Date();
    const fila = {
      datos,
      autorCorreo: t.correo,
      autorNombre: t.nombre,
      actualizado: ahora,
    };
    // la escritura solo procede si la revisión sigue siendo la que leyó el técnico
    const guardado =
      revision === 0
        ? await this.prisma.topologiaPractica
            .create({ data: { id: 1, revision: 1, ...fila } })
            .then(() => true)
            .catch((e: { code?: string }) => {
              if (e?.code === 'P2002') return false;
              throw e;
            })
        : (
            await this.prisma.topologiaPractica.updateMany({
              where: { id: 1, revision },
              data: { revision: revision + 1, ...fila },
            })
          ).count === 1;
    if (!guardado) {
      const actual = await this.leer();
      return {
        ok: true,
        conflicto: true,
        revision: actual.revision,
        autor: actual.autor,
        actualizado: actual.actualizado,
      };
    }
    await this.limpiarFotos(datos);
    return {
      ok: true,
      revision: revision + 1,
      autor: t.nombre,
      actualizado: ahora.toISOString(),
    };
  }

  /** Las fotos que llevan una semana sin aparecer en la topología se borran. */
  private async limpiarFotos(datos: string) {
    const limite = new Date(Date.now() - DIAS_FOTO_SUELTA * 86_400_000);
    const viejas = await this.prisma.fotoPractica.findMany({
      where: { fecha: { lt: limite } },
      select: { id: true },
    });
    const borrar = fotosSueltas(
      datos,
      viejas.map((f) => f.id),
    );
    if (borrar.length)
      await this.prisma.fotoPractica.deleteMany({
        where: { id: { in: borrar } },
      });
  }

  async subirFoto(t: TecnicoBeta, data: string) {
    const f = leerFoto(data, MAXIMO_FOTO_PRACTICA);
    const creada = await this.prisma.fotoPractica.create({
      data: {
        correo: t.correo,
        mime: f.mime,
        bytes: f.datos.length,
        datos: new Uint8Array(f.datos),
      },
      select: { id: true },
    });
    return { ok: true, id: creada.id };
  }

  /** Cualquier técnico registrado ve las fotos del lienzo común. */
  async foto(id: string) {
    const f = ID.test(id)
      ? await this.prisma.fotoPractica.findUnique({ where: { id } })
      : null;
    if (!f)
      throw new NotFoundException({
        ok: false,
        error: 'No se encontró la foto.',
      });
    return {
      ok: true,
      mime: f.mime,
      base64: Buffer.from(f.datos).toString('base64'),
    };
  }
}
