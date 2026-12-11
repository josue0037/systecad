import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import {
  compararNodos,
  datosDeNodo,
  fusionarNodos,
  resumirCambios,
} from '@compuzells/core';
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
  origen: true,
  restauraDe: true,
} satisfies Prisma.VersionNodoSelect;

const no = (error: string) => new BadRequestException({ ok: false, error });
const soloValidador = (t: TecnicoBeta, que: string) => {
  if (!t.validador)
    throw new ForbiddenException({
      ok: false,
      error: `Solo un validador puede ${que}.`,
    });
};

@Injectable()
export class NodosService {
  constructor(private readonly prisma: PrismaService) {}

  /**
   * Todos ven los nodos "todos"; los restringidos, su lista y los validadores.
   * Uno archivado solo lo abre un validador (para revisarlo o recuperarlo).
   */
  private visibles(t: TecnicoBeta): Prisma.NodoCompartidoWhereInput {
    return t.validador
      ? {}
      : {
          archivado: null,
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
      where: { ...this.visibles(t), archivado: null },
      orderBy: { nombre: 'asc' },
    });
    // los archivados solo los ve un validador, aparte
    const archivados = t.validador
      ? await this.prisma.nodoCompartido.findMany({
          where: { archivado: { not: null } },
          orderBy: { archivado: 'desc' },
          select: {
            id: true,
            nombre: true,
            versionActual: true,
            archivado: true,
            archivadoNombre: true,
            motivoArchivo: true,
          },
        })
      : [];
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
      archivados: archivados.map((a) => ({
        id: a.id,
        nombre: a.nombre,
        version: a.versionActual,
        archivado: a.archivado?.toISOString() ?? '',
        archivadoNombre: a.archivadoNombre ?? '',
        motivo: a.motivoArchivo ?? '',
      })),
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
        origen: v.origen,
        restauraDe: v.restauraDe,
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
            origen: 'inicial',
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

  private async datosVersion(nodoId: string, numero: number) {
    const v = await this.prisma.versionNodo.findUnique({
      where: { nodoId_numero: { nodoId, numero } },
      select: { datos: true },
    });
    if (!v) throw no('Esa versión del nodo no existe.');
    return v.datos;
  }

  /**
   * Publica `datos` como la versión siguiente. Si otro validador publicó en
   * ese mismo momento, no se pisa: se pide intentar de nuevo.
   */
  private async nuevaVersion(
    t: TecnicoBeta,
    nodoId: string,
    desde: number,
    datos: string,
    v: {
      resumen: string;
      origen: 'directo' | 'restauracion';
      restauraDe?: number;
    },
  ) {
    const r = revisarDatos(datos);
    const numero = desde + 1;
    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      const movida = await tx.nodoCompartido.updateMany({
        where: { id: nodoId, versionActual: desde },
        data: { versionActual: numero, nombre: r.nombre, actualizado: ahora },
      });
      if (movida.count !== 1)
        throw no('Alguien acaba de publicar otra versión. Intenta de nuevo.');
      await tx.versionNodo.create({
        data: {
          nodoId,
          numero,
          datos,
          resumen: v.resumen.slice(0, 600),
          equipos: r.equipos,
          conexiones: r.conexiones,
          propuestoPor: t.correo,
          propuestoNombre: t.nombre,
          aprobadoPor: t.correo,
          aprobadoNombre: t.nombre,
          fecha: ahora,
          origen: v.origen,
          restauraDe: v.restauraDe ?? null,
        },
      });
    });
    return { ok: true, version: numero };
  }

  /**
   * Un validador publica su cambio sin revisión ni fotos (la app le pide
   * confirmarlo dos veces). Queda con su nombre; si fue un error, se
   * restaura una versión anterior.
   */
  async publicar(
    t: TecnicoBeta,
    id: string,
    d: { base: number; datos: string; texto: string },
  ) {
    soloValidador(t, 'publicar un cambio sin revisión');
    const n = await this.nodo(t, id);
    if (d.base < 1 || d.base > n.versionActual)
      throw no('Esa versión del nodo no existe.');
    const texto = d.texto.trim();
    if (texto.length < 3) throw no('Escribe qué cambiaste y por qué.');
    revisarDatos(d.datos);
    const actual = await this.datosVersion(id, n.versionActual);
    let datos = d.datos;
    if (d.base !== n.versionActual) {
      const base = await this.datosVersion(id, d.base);
      const f = fusionarNodos(base, d.datos, actual);
      if (f.conflictos.length)
        throw no(
          `Editaste la versión ${d.base} y la ${n.versionActual} ya cambió lo mismo: ${f.conflictos.slice(0, 5).join(', ')}${f.conflictos.length > 5 ? '…' : ''}. Descarta tu borrador y vuelve a editar la versión actual.`,
        );
      datos = JSON.stringify(f.nodo);
    }
    const cambios = compararNodos(actual, datos).cambios;
    if (!cambios.length) throw no('Tu cambio ya está en la versión actual.');
    return this.nuevaVersion(t, id, n.versionActual, datos, {
      resumen: `${texto.slice(0, 200)} · ${resumirCambios(cambios)}`,
      origen: 'directo',
    });
  }

  /** Vuelve a publicar el contenido de una versión anterior como la versión siguiente; no se borra nada. */
  async restaurar(t: TecnicoBeta, id: string, numero: number, motivo: string) {
    soloValidador(t, 'restaurar una versión');
    const n = await this.nodo(t, id);
    if (numero === n.versionActual) throw no('Esa ya es la versión actual.');
    const texto = motivo.trim();
    if (texto.length < 3) throw no('Escribe por qué se restaura.');
    const datos = await this.datosVersion(id, numero);
    const actual = await this.datosVersion(id, n.versionActual);
    const cambios = compararNodos(actual, datos).cambios;
    return this.nuevaVersion(t, id, n.versionActual, datos, {
      resumen: `Se restauró la versión ${numero}: ${texto.slice(0, 200)}${cambios.length ? ` · ${resumirCambios(cambios)}` : ''}`,
      origen: 'restauracion',
      restauraDe: numero,
    });
  }

  /** Oculta el nodo para todos (p. ej. uno repetido). No se borra nada: se recupera desde Archivados. */
  async archivar(t: TecnicoBeta, id: string, motivo: string) {
    soloValidador(t, 'archivar un nodo');
    const n = await this.nodo(t, id);
    if (n.archivado) throw no('Este nodo ya está archivado.');
    const texto = motivo.trim();
    if (texto.length < 3)
      throw no('Escribe por qué se archiva (p. ej. está repetido).');
    await this.prisma.nodoCompartido.update({
      where: { id },
      data: {
        archivado: new Date(),
        archivadoPor: t.correo,
        archivadoNombre: t.nombre,
        motivoArchivo: texto.slice(0, 500),
      },
    });
    return { ok: true };
  }

  async recuperar(t: TecnicoBeta, id: string) {
    soloValidador(t, 'recuperar un nodo archivado');
    const n = await this.nodo(t, id);
    if (!n.archivado) throw no('Este nodo no está archivado.');
    await this.prisma.nodoCompartido.update({
      where: { id },
      data: {
        archivado: null,
        archivadoPor: null,
        archivadoNombre: null,
        motivoArchivo: null,
      },
    });
    return { ok: true };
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
