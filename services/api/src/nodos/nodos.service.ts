import { Injectable, NotFoundException } from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { BuscarRadioDto } from './dto/buscar-radio.dto';
import { CreateNodoDto } from './dto/create-nodo.dto';
import { UpdateNodoDto } from './dto/update-nodo.dto';
import { asNumber, toJson } from '../common/helpers';

const vivosNodo: Prisma.NodoWhereInput = { deleted_at: null };
const vivosInstancia: Prisma.InstanciaDispositivoWhereInput = { deleted_at: null };
const vivosEnlace: Prisma.EnlaceInternodoWhereInput = { deleted_at: null };

// Nombres reales de las columnas (snake_case) para la consulta PostGIS
interface NodoRadioRow {
  id: string;
  nombre_nodo: string;
  latitud: string | number;
  longitud: string | number;
  estado_operativo: string;
  distancia_m: number;
}

@Injectable()
export class NodosService {
  constructor(private readonly prisma: PrismaService) {}

  create(dto: CreateNodoDto) {
    return this.prisma.nodo.create({ data: dto }).then(toJson);
  }

  async findAll(buscar?: string) {
    const nodos = await this.prisma.nodo.findMany({
      where: {
        ...vivosNodo,
        ...(buscar
          ? { nombreNodo: { contains: buscar, mode: 'insensitive' } }
          : {}),
      },
      orderBy: { created_at: 'desc' },
      include: { instancias: { where: vivosInstancia } },
    });
    return nodos.map((n) => ({
      ...toJson(n),
      instanciasN: n.instancias.length,
    }));
  }

  async findOne(id: string) {
    const nodo = await this.prisma.nodo.findFirst({
      where: { id, ...vivosNodo },
      include: {
        instancias: {
          where: vivosInstancia,
          include: { catalogo: true },
        },
        enlacesOrigen: { where: vivosEnlace },
        enlacesDestino: { where: vivosEnlace },
      },
    });
    if (!nodo) throw new NotFoundException('Nodo no encontrado');
    return toJson(nodo);
  }

  async update(id: string, dto: UpdateNodoDto) {
    await this.findOne(id);
    return this.prisma.nodo
      .update({ where: { id }, data: dto })
      .then(toJson);
  }

  async remove(id: string) {
    await this.findOne(id);
    // Soft delete: se conserva para sincronización offline (se replica el borrado)
    await this.prisma.nodo.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return { eliminado: true };
  }

  /** Nodos dentro de un radio (metros) alrededor de lat/lng, usando PostGIS. */
  async porRadio(dto: BuscarRadioDto) {
    const rows = await this.prisma.$queryRaw<NodoRadioRow[]>`
      SELECT id, nombre_nodo, latitud, longitud, estado_operativo,
             ST_Distance(
               ST_Transform(geom, 4326)::geography,
               ST_SetSRID(ST_MakePoint(${dto.lng}, ${dto.lat}), 4326)::geography
             ) AS distancia_m
      FROM nodo
      WHERE deleted_at IS NULL
        AND ST_DWithin(
          ST_Transform(geom, 4326)::geography,
          ST_SetSRID(ST_MakePoint(${dto.lng}, ${dto.lat}), 4326)::geography,
          ${dto.radioM}
        )
      ORDER BY distancia_m ASC
    `;

    return rows.map((r) => ({
      id: r.id,
      nombreNodo: r.nombre_nodo,
      latitud: asNumber(r.latitud),
      longitud: asNumber(r.longitud),
      estadoOperativo: r.estado_operativo,
      distanciaM: Math.round(r.distancia_m),
    }));
  }
}