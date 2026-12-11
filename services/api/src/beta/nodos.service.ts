import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import { datosDeNodo } from '@compuzells/core';
import { PrismaService } from '../prisma/prisma.service';
import type { TecnicoBeta } from './tecnico.decorator';

/** Un nodo exportado pesa de 20 a 200 KB; más de esto no es un nodo. */
export const MAXIMO_NODO = 1_500_000;

/** Revisa que sea el JSON que exporta Archivo y saca nombre y tamaño. */
export function revisarDatos(texto: string): {
  nombre: string;
  equipos: number;
  conexiones: number;
} {
  if (texto.length > MAXIMO_NODO)
    throw new BadRequestException({
      ok: false,
      error: 'El nodo es demasiado grande.',
    });
  let crudo: unknown;
  try {
    crudo = JSON.parse(texto);
  } catch {
    throw new BadRequestException({
      ok: false,
      error: 'El nodo no es un JSON válido.',
    });
  }
  const c = crudo as { formato?: unknown; datos?: unknown };
  if (
    !c ||
    typeof c !== 'object' ||
    typeof c.formato !== 'number' ||
    !c.datos ||
    typeof c.datos !== 'object'
  ) {
    throw new BadRequestException({
      ok: false,
      error: 'No es un nodo exportado de Systecad.',
    });
  }
  const d = datosDeNodo(crudo);
  const nombre =
    typeof d.diagram.name === 'string' && d.diagram.name.trim()
      ? d.diagram.name.trim().slice(0, 120)
      : 'Nodo sin nombre';
  return {
    nombre,
    equipos: Object.keys(d.devices).length,
    conexiones: Object.keys(d.connections).length,
  };
}

const resumenVersion = {
  numero: true,
  resumen: true,
  equipos: true,
  conexiones: true,
  propuestoNombre: true,
  aprobadoNombre: true,
  fecha: true,
} satisfies Prisma.VersionNodoSelect;

@Injectable()
export class NodosService {
  constructor(private readonly prisma: PrismaService) {}

  /** Todos ven los nodos "todos"; los restringidos, su lista y los validadores. */
  private visibles(t: TecnicoBeta): Prisma.NodoCompartidoWhereInput {
    return t.validador
      ? {}
      : {
          OR: [
            { visibilidad: 'todos' },
            { accesos: { some: { correo: t.correo } } },
          ],
        };
  }

  async nodo(t: TecnicoBeta, id: string) {
    if (!/^[0-9a-f-]{36}$/i.test(id))
      throw new NotFoundException({ ok: false, error: 'No existe ese nodo.' });
    const n = await this.prisma.nodoCompartido.findFirst({
      where: { id, ...this.visibles(t) },
    });
    if (!n)
      throw new NotFoundException({
        ok: false,
        error: 'No existe ese nodo o no tienes acceso.',
      });
    return n;
  }

  async listar(t: TecnicoBeta) {
    const nodos = await this.prisma.nodoCompartido.findMany({
      where: this.visibles(t),
      orderBy: { nombre: 'asc' },
    });
    const versiones = await this.prisma.versionNodo.findMany({
      where: {
        OR: nodos.map((n) => ({ nodoId: n.id, numero: n.versionActual })),
      },
      select: { nodoId: true, ...resumenVersion },
    });
    const porNodo = new Map(versiones.map((v) => [v.nodoId, v]));
    // propuestas por revisar: todas para un validador; las suyas para un técnico
    const pendientes = await this.prisma.propuestaNodo.groupBy({
      by: ['nodoId'],
      where: {
        nodoId: { in: nodos.map((n) => n.id) },
        estado: 'pendiente',
        ...(t.validador ? {} : { autorCorreo: t.correo }),
      },
      _count: { _all: true },
    });
    const pendientesPorNodo = new Map(
      pendientes.map((p) => [p.nodoId, p._count._all]),
    );
    return {
      ok: true,
      nodos: nodos.map((n) => {
        const v = porNodo.get(n.id);
        return {
          id: n.id,
          nombre: n.nombre,
          version: n.versionActual,
          visibilidad: n.visibilidad,
          actualizado: n.actualizado.toISOString(),
          resumen: v?.resumen ?? '',
          equipos: v?.equipos ?? 0,
          conexiones: v?.conexiones ?? 0,
          aprobadoNombre: v?.aprobadoNombre ?? '',
          pendientes: pendientesPorNodo.get(n.id) ?? 0,
        };
      }),
    };
  }

  async version(t: TecnicoBeta, id: string, numero?: number) {
    const n = await this.nodo(t, id);
    const v = await this.prisma.versionNodo.findUnique({
      where: {
        nodoId_numero: { nodoId: id, numero: numero ?? n.versionActual },
      },
    });
    if (!v)
      throw new NotFoundException({
        ok: false,
        error: 'No existe esa versión.',
      });
    return {
      ok: true,
      nodo: {
        id: n.id,
        nombre: n.nombre,
        versionActual: n.versionActual,
        visibilidad: n.visibilidad,
      },
      version: {
        numero: v.numero,
        resumen: v.resumen,
        propuestoNombre: v.propuestoNombre,
        aprobadoNombre: v.aprobadoNombre,
        fecha: v.fecha.toISOString(),
        datos: v.datos,
      },
    };
  }

  async versiones(t: TecnicoBeta, id: string) {
    await this.nodo(t, id);
    const vs = await this.prisma.versionNodo.findMany({
      where: { nodoId: id },
      orderBy: { numero: 'desc' },
      select: resumenVersion,
    });
    return {
      ok: true,
      versiones: vs.map((v) => ({ ...v, fecha: v.fecha.toISOString() })),
    };
  }

  /** Un validador sube un nodo de Mis nodos como versión 1. */
  async crear(t: TecnicoBeta, datos: string) {
    if (!t.validador)
      throw new ForbiddenException({
        ok: false,
        error: 'Solo un validador puede compartir un nodo.',
      });
    const r = revisarDatos(datos);
    const n = await this.prisma.nodoCompartido.create({
      data: {
        nombre: r.nombre,
        creadoPor: t.correo,
        versiones: {
          create: {
            numero: 1,
            datos,
            resumen: 'Versión inicial',
            equipos: r.equipos,
            conexiones: r.conexiones,
            propuestoPor: t.correo,
            propuestoNombre: t.nombre,
            aprobadoPor: t.correo,
            aprobadoNombre: t.nombre,
          },
        },
      },
    });
    return { ok: true, id: n.id, version: 1 };
  }

  /** Quién lo ve: "todos" o "restringido" a una lista de correos (los validadores siempre). */
  async acceso(
    t: TecnicoBeta,
    id: string,
    visibilidad: 'todos' | 'restringido',
    correos: string[],
  ) {
    if (!t.validador)
      throw new ForbiddenException({
        ok: false,
        error: 'Solo un validador puede cambiar quién ve un nodo.',
      });
    await this.nodo(t, id);
    const lista = [
      ...new Set(correos.map((c) => c.trim().toLowerCase()).filter(Boolean)),
    ];
    await this.prisma.$transaction([
      this.prisma.nodoCompartido.update({
        where: { id },
        data: { visibilidad },
      }),
      this.prisma.accesoNodo.deleteMany({ where: { nodoId: id } }),
      this.prisma.accesoNodo.createMany({
        data: lista.map((correo) => ({ nodoId: id, correo })),
      }),
    ]);
    return { ok: true, visibilidad, correos: lista };
  }
}
