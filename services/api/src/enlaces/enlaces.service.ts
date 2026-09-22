import {
  BadRequestException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { EstadoEnlace, Prisma } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateEnlaceDto } from './dto/create-enlace.dto';
import { UpdateEnlaceDto } from './dto/update-enlace.dto';
import { toJson } from '../common/helpers';

const vivos: Prisma.EnlaceInternodoWhereInput = { deleted_at: null };

// Instancia del nodo ORIGEN (radia hacia el destino); la del DESTINO radia hacia el origen.
const INSTANCIA_SELECT = {
  id: true,
  numeroSerie: true,
  modelo: { select: { nombre: true, marca: true } },
} satisfies Prisma.DispositivoTopologiaSelect;

const ENLACE_INCLUDE = {
  nodoOrigen: { select: { id: true, nombreNodo: true } },
  nodoDestino: { select: { id: true, nombreNodo: true } },
  instanciaEmisora: { select: INSTANCIA_SELECT },
  instanciaReceptora: { select: INSTANCIA_SELECT },
} satisfies Prisma.EnlaceInternodoInclude;

// ---------------------------------------------------------------------------
// Estado agregado por leg — mapa explícito (CAIDO > DEGRADADO > INACTIVO > ACTIVO).
// La BD fuerza la misma regla con el CHECK enlace_estado_agregado.
// ---------------------------------------------------------------------------
const SEVERIDAD: Record<EstadoEnlace, number> = {
  ACTIVO: 0,
  INACTIVO: 1,
  DEGRADADO: 2,
  CAIDO: 3,
};
const POR_SEVERIDAD: EstadoEnlace[] = ['ACTIVO', 'INACTIVO', 'DEGRADADO', 'CAIDO'];

function estadoAgregado(tx: EstadoEnlace, rx: EstadoEnlace): EstadoEnlace {
  return POR_SEVERIDAD[Math.max(SEVERIDAD[tx], SEVERIDAD[rx])];
}

/** Etiqueta legible de una instancia (para el refuerzo del campo legacy de equipo). */
function infoInstancia(i?: {
  numeroSerie: string | null;
  modelo: { nombre: string; marca: string | null };
} | null): string | null {
  if (!i) return null;
  const nombre = [i.modelo?.marca, i.modelo?.nombre].filter(Boolean).join(' ');
  return `${nombre || 'Equipo'} · ${i.numeroSerie ?? 'sin serie'}`.trim();
}

interface EnlaceActual {
  nodoOrigenId: string;
  nodoDestinoId: string;
  estadoLegTx: EstadoEnlace;
  estadoLegRx: EstadoEnlace;
}

/** Traduce errores de constraint de Prisma a HTTP 400/404 legibles. */
function tratarError(e: unknown): never {
  if (e instanceof Prisma.PrismaClientKnownRequestError) {
    if (e.code === 'P2003')
      throw new BadRequestException('Referencia inválida: el nodo o la instancia no existe');
    if (e.code === 'P2025')
      throw new NotFoundException('Enlace o instancia no encontrado');
  }
  throw e;
}

@Injectable()
export class EnlacesService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateEnlaceDto) {
    await this.validar(dto);
    const estadoLegTx = dto.estadoLegTx ?? 'ACTIVO';
    const estadoLegRx = dto.estadoLegRx ?? 'ACTIVO';
    const data: Prisma.EnlaceInternodoCreateInput = {
      nodoOrigen: { connect: { id: dto.nodoOrigenId } },
      nodoDestino: { connect: { id: dto.nodoDestinoId } },
      tipoMedio: dto.tipoMedio,
      estadoLegTx,
      estadoLegRx,
      estadoEnlace: estadoAgregado(estadoLegTx, estadoLegRx),
      ...(dto.distanciaKm !== undefined && { distanciaKm: dto.distanciaKm }),
      ...(dto.gananciaTxDb !== undefined && { gananciaTxDb: dto.gananciaTxDb }),
      ...(dto.gananciaRxDb !== undefined && { gananciaRxDb: dto.gananciaRxDb }),
      ...(dto.perdidaDb !== undefined && { perdidaDb: dto.perdidaDb }),
      ...(dto.frecuenciaGhz !== undefined && { frecuenciaGhz: dto.frecuenciaGhz }),
    };
    if (dto.instanciaEmisoraId || dto.equipoEmisor) {
      const instanciaEmisora = dto.instanciaEmisoraId
        ? await this.prisma.dispositivoTopologia.findFirst({
            where: { id: dto.instanciaEmisoraId },
            include: { modelo: true },
          })
        : null;
      data.instanciaEmisora = instanciaEmisora
        ? { connect: { id: instanciaEmisora.id } }
        : undefined;
      data.equipoEmisor = instanciaEmisora
        ? infoInstancia(instanciaEmisora)
        : dto.equipoEmisor ?? undefined;
    }
    if (dto.instanciaReceptoraId || dto.equipoReceptor) {
      const instanciaReceptora = dto.instanciaReceptoraId
        ? await this.prisma.dispositivoTopologia.findFirst({
            where: { id: dto.instanciaReceptoraId },
            include: { modelo: true },
          })
        : null;
      data.instanciaReceptora = instanciaReceptora
        ? { connect: { id: instanciaReceptora.id } }
        : undefined;
      data.equipoReceptor = instanciaReceptora
        ? infoInstancia(instanciaReceptora)
        : dto.equipoReceptor ?? undefined;
    }
    return this.prisma.enlaceInternodo
      .create({ data, include: ENLACE_INCLUDE })
      .then(toJson)
      .catch(tratarError);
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
    // findOne carga el registro vivo (incluye patrón 404 y los legs actuales)
    const actual = await this.findOne(id);
    await this.validar(dto, actual);
    const estadoLegTx = dto.estadoLegTx ?? actual.estadoLegTx;
    const estadoLegRx = dto.estadoLegRx ?? actual.estadoLegRx;
    const data: Prisma.EnlaceInternodoUpdateInput = {
      ...dto,
      estadoEnlace: estadoAgregado(estadoLegTx, estadoLegRx),
    };
    if (dto.instanciaEmisoraId) {
      const instanciaEmisora = await this.prisma.dispositivoTopologia.findFirst({
        where: { id: dto.instanciaEmisoraId },
        include: { modelo: true },
      });
      data.instanciaEmisora = { connect: { id: dto.instanciaEmisoraId } };
      data.equipoEmisor = instanciaEmisora ? infoInstancia(instanciaEmisora) : undefined;
    }
    if (dto.instanciaReceptoraId) {
      const instanciaReceptora = await this.prisma.dispositivoTopologia.findFirst({
        where: { id: dto.instanciaReceptoraId },
        include: { modelo: true },
      });
      data.instanciaReceptora = { connect: { id: dto.instanciaReceptoraId } };
      data.equipoReceptor = instanciaReceptora ? infoInstancia(instanciaReceptora) : undefined;
    }
    return this.prisma.enlaceInternodo
      .update({ where: { id }, data, include: ENLACE_INCLUDE })
      .then(toJson)
      .catch(tratarError);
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

  // -------------------------------------------------------------------------
  // Validación de negocio (origen≠destino, nodos e instancias vivas por leg)
  // -------------------------------------------------------------------------
  private async validar(dto: CreateEnlaceDto | UpdateEnlaceDto, actual?: EnlaceActual) {
    const origenId = dto.nodoOrigenId ?? actual?.nodoOrigenId;
    const destinoId = dto.nodoDestinoId ?? actual?.nodoDestinoId;
    if (!origenId || !destinoId) return;
    if (origenId === destinoId)
      throw new BadRequestException('ORIGEN y DESTINO deben ser nodos distintos');

    const instanciaEmisoraId = dto.instanciaEmisoraId;
    if (instanciaEmisoraId)
      await this.validarInstanciaLeg('emisora', instanciaEmisoraId, origenId);
    const instanciaReceptoraId = dto.instanciaReceptoraId;
    if (instanciaReceptoraId)
      await this.validarInstanciaLeg('receptora', instanciaReceptoraId, destinoId);
  }

  private async validarInstanciaLeg(
    lado: 'emisora' | 'receptora',
    id: string,
    nodoId: string,
  ) {
    const instancia = await this.prisma.dispositivoTopologia.findFirst({
      where: { id },
      include: { diagrama: { select: { nodoId: true } } },
    });
    if (!instancia)
      throw new BadRequestException(`La instancia ${lado} no existe`);
    if (instancia.diagrama.nodoId !== nodoId)
      throw new BadRequestException(
        `La instancia ${lado} debe pertenecer al nodo ${lado === 'emisora' ? 'origen' : 'destino'}`,
      );
  }
}
