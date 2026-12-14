import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
} from '@nestjs/common';
import { compararNodos, fusionarNodos, resumirCambios } from '@compuzells/core';
import { PrismaService } from '../prisma/prisma.service';
import { DIAS_DESCARTADO, leerFoto, MAXIMO_FOTOS } from './avisos.service';
import { NodosService, revisarDatos } from './nodos.service';
import type { TecnicoBeta } from './tecnico.decorator';

export interface NuevaPropuesta {
  base: number;
  datos: string;
  texto: string;
  fotos: string[];
}

const UUID = /^[0-9a-f-]{36}$/i;
const no = (error: string) => new BadRequestException({ ok: false, error });

@Injectable()
export class PropuestasService {
  private ultimaLimpieza = 0;

  constructor(
    private readonly prisma: PrismaService,
    private readonly nodos: NodosService,
  ) {}

  /** Rechazadas o retiradas hace más de 90 días se borran con sus fotos; corre como mucho una vez por hora. */
  async limpiar(ahora = Date.now()) {
    if (ahora - this.ultimaLimpieza < 3_600_000) return 0;
    this.ultimaLimpieza = ahora;
    const limite = new Date(ahora - DIAS_DESCARTADO * 86_400_000);
    const r = await this.prisma.propuestaNodo.deleteMany({
      where: {
        estado: { in: ['rechazada', 'retirada'] },
        revisado: { lt: limite },
      },
    });
    return r.count;
  }

  private async datosVersion(nodoId: string, numero: number) {
    const v = await this.prisma.versionNodo.findUnique({
      where: { nodoId_numero: { nodoId, numero } },
      select: { datos: true },
    });
    if (!v) throw no('Esa versión del nodo no existe.');
    return v.datos;
  }

  /** Los validadores ven las pendientes; cada técnico, las suyas (también las ya revisadas). */
  async listar(t: TecnicoBeta, nodoId: string) {
    await this.nodos.nodo(t, nodoId);
    await this.limpiar();
    const ps = await this.prisma.propuestaNodo.findMany({
      where: {
        nodoId,
        OR: [
          ...(t.validador ? [{ estado: 'pendiente' }] : []),
          { autorCorreo: t.correo },
        ],
      },
      orderBy: { fecha: 'desc' },
      take: 50,
      include: { fotos: { select: { id: true }, orderBy: { orden: 'asc' } } },
    });
    return { ok: true, propuestas: ps.map((p) => this.resumen(t, p)) };
  }

  private resumen(
    t: TecnicoBeta,
    p: {
      id: string;
      base: number;
      texto: string;
      resumen: string;
      autorCorreo: string;
      autorNombre: string;
      fecha: Date;
      estado: string;
      motivo: string | null;
      revisadoNombre: string | null;
      versionCreada: number | null;
      fotos: { id: string }[];
    },
  ) {
    return {
      id: p.id,
      base: p.base,
      texto: p.texto,
      resumen: p.resumen,
      autorNombre: p.autorNombre,
      fecha: p.fecha.toISOString(),
      estado: p.estado,
      motivo: p.motivo,
      revisadoNombre: p.revisadoNombre,
      versionCreada: p.versionCreada,
      fotos: p.fotos.map((f) => f.id),
      mia: p.autorCorreo === t.correo,
      puedeRevisar: t.validador && p.estado === 'pendiente',
    };
  }

  private async propuesta(t: TecnicoBeta, nodoId: string, id: string) {
    await this.nodos.nodo(t, nodoId);
    const p = UUID.test(id)
      ? await this.prisma.propuestaNodo.findFirst({
          where: { id, nodoId },
          include: {
            fotos: { select: { id: true }, orderBy: { orden: 'asc' } },
          },
        })
      : null;
    if (!p || (!t.validador && p.autorCorreo !== t.correo))
      throw new NotFoundException({
        ok: false,
        error: 'No existe esa propuesta.',
      });
    return p;
  }

  /** Con los datos, para compararla con su base en la app. */
  async leer(t: TecnicoBeta, nodoId: string, id: string) {
    const p = await this.propuesta(t, nodoId, id);
    return { ok: true, propuesta: { ...this.resumen(t, p), datos: p.datos } };
  }

  async crear(t: TecnicoBeta, nodoId: string, d: NuevaPropuesta) {
    const n = await this.nodos.nodo(t, nodoId);
    if (d.base < 1 || d.base > n.versionActual)
      throw no('Esa versión del nodo no existe.');
    if (d.fotos.length === 0)
      throw no('Un cambio necesita al menos una foto de cómo quedó.');
    if (d.fotos.length > MAXIMO_FOTOS)
      throw no(`Máximo ${MAXIMO_FOTOS} fotos.`);
    revisarDatos(d.datos);
    const base = await this.datosVersion(nodoId, d.base);
    const cambios = compararNodos(base, d.datos).cambios;
    if (!cambios.length) throw no('La propuesta no cambia nada del nodo.');
    const fotos = d.fotos.map((f) => leerFoto(f));
    const p = await this.prisma.propuestaNodo.create({
      data: {
        nodoId,
        base: d.base,
        datos: d.datos,
        texto: d.texto.trim(),
        resumen: resumirCambios(cambios),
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
    return { ok: true, id: p.id };
  }

  /**
   * Nueva versión con lo que propuso el técnico. Si ya se aprobó otra
   * después de su base, se fusiona; si tocan las mismas piezas, no se
   * aprueba y se dice cuáles.
   */
  async aprobar(t: TecnicoBeta, nodoId: string, id: string) {
    if (!t.validador)
      throw new ForbiddenException({
        ok: false,
        error: 'Solo un validador puede aprobar cambios.',
      });
    const p = await this.propuesta(t, nodoId, id);
    if (p.estado !== 'pendiente') throw no('Esta propuesta ya se revisó.');
    const n = await this.nodos.nodo(t, nodoId);
    const actual = await this.datosVersion(nodoId, n.versionActual);
    let datos = p.datos;
    if (p.base !== n.versionActual) {
      const base = await this.datosVersion(nodoId, p.base);
      const f = fusionarNodos(base, p.datos, actual);
      if (f.conflictos.length)
        throw no(
          `Se hizo sobre la versión ${p.base} y la versión ${n.versionActual} ya cambió lo mismo: ${f.conflictos.slice(0, 5).join(', ')}${f.conflictos.length > 5 ? '…' : ''}. Recházala para que el técnico la rehaga sobre la versión actual.`,
        );
      datos = JSON.stringify(f.nodo);
    }
    const r = revisarDatos(datos);
    const cambios = compararNodos(actual, datos).cambios;
    if (!cambios.length)
      throw no('Lo que propone ya está en la versión actual.');
    const numero = n.versionActual + 1;
    const ahora = new Date();
    await this.prisma.$transaction(async (tx) => {
      // si otro validador aprobó otra en este momento, no se pisa
      const movida = await tx.nodoCompartido.updateMany({
        where: { id: nodoId, versionActual: n.versionActual },
        data: { versionActual: numero, nombre: r.nombre, actualizado: ahora },
      });
      if (movida.count !== 1)
        throw no(
          'Otro validador acaba de aprobar un cambio. Intenta de nuevo.',
        );
      await tx.versionNodo.create({
        data: {
          nodoId,
          numero,
          datos,
          resumen: `${p.texto.slice(0, 200)} · ${resumirCambios(cambios)}`,
          equipos: r.equipos,
          conexiones: r.conexiones,
          propuestoPor: p.autorCorreo,
          propuestoNombre: p.autorNombre,
          aprobadoPor: t.correo,
          aprobadoNombre: t.nombre,
          fecha: ahora,
        },
      });
      await tx.propuestaNodo.update({
        where: { id: p.id },
        data: {
          estado: 'aprobada',
          revisadoPor: t.correo,
          revisadoNombre: t.nombre,
          revisado: ahora,
          versionCreada: numero,
        },
      });
    });
    return { ok: true, version: numero };
  }

  async rechazar(t: TecnicoBeta, nodoId: string, id: string, motivo: string) {
    if (!t.validador)
      throw new ForbiddenException({
        ok: false,
        error: 'Solo un validador puede rechazar cambios.',
      });
    return this.cerrar(t, nodoId, id, 'rechazada', motivo.trim());
  }

  /** El autor la quita antes de que la revisen. */
  async retirar(t: TecnicoBeta, nodoId: string, id: string) {
    const p = await this.propuesta(t, nodoId, id);
    if (p.autorCorreo !== t.correo)
      throw new ForbiddenException({
        ok: false,
        error: 'Solo quien la mandó puede retirarla.',
      });
    return this.cerrar(t, nodoId, id, 'retirada', null);
  }

  private async cerrar(
    t: TecnicoBeta,
    nodoId: string,
    id: string,
    estado: 'rechazada' | 'retirada',
    motivo: string | null,
  ) {
    const p = await this.propuesta(t, nodoId, id);
    if (p.estado !== 'pendiente') throw no('Esta propuesta ya se revisó.');
    await this.prisma.propuestaNodo.update({
      where: { id: p.id },
      data: {
        estado,
        motivo: motivo || null,
        revisadoPor: t.correo,
        revisadoNombre: t.nombre,
        revisado: new Date(),
      },
    });
    return { ok: true };
  }
}
