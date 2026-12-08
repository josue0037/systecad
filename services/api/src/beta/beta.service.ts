import { Injectable } from '@nestjs/common';
import { PrismaService } from '../prisma/prisma.service';
import { FeedbackBetaDto, ValidacionBetaDto } from './beta.dto';

export const LIMITE_FEEDBACK_DIA = 20;
export const LIMITE_VALIDACIONES_DIA = 60;

/** Inicio del día en Ciudad de México (UTC−6, sin horario de verano desde 2022). */
export function inicioDelDia(ahora = new Date()): Date {
  const mx = new Date(ahora.getTime() - 6 * 3600_000);
  return new Date(
    Date.UTC(mx.getUTCFullYear(), mx.getUTCMonth(), mx.getUTCDate()) +
      6 * 3600_000,
  );
}

const correo = (c: string) => c.trim().toLowerCase();

/** Las respuestas tienen la misma forma que daba el Apps Script de la hoja ({ ok, error?, codigo? }). */
@Injectable()
export class BetaService {
  constructor(private readonly prisma: PrismaService) {}

  async feedback(d: FeedbackBetaDto) {
    const c = correo(d.correo);
    const hoy = await this.prisma.feedbackBeta.count({
      where: { correo: c, fecha: { gte: inicioDelDia() } },
    });
    if (hoy >= LIMITE_FEEDBACK_DIA)
      return {
        ok: false,
        codigo: 'LIMITE',
        error: `Llegaste al límite de ${LIMITE_FEEDBACK_DIA} comentarios por día.`,
      };
    await this.prisma.feedbackBeta.create({
      data: {
        correo: c,
        nombre: d.nombre,
        tipo: d.tipo,
        texto: d.texto,
        ficha: d.ficha || null,
        pantalla: d.pantalla || null,
        dispositivo: d.dispositivo || null,
        version: d.version,
        topologia: d.topologia || null,
      },
    });
    return { ok: true };
  }

  async validacion(d: ValidacionBetaDto) {
    const c = correo(d.correo);
    if (d.decision === 'RECHAZAR' && !d.motivo)
      return { ok: false, error: 'falta motivo' };
    const hoy = await this.prisma.validacionBeta.count({
      where: { correo: c, fecha: { gte: inicioDelDia() } },
    });
    if (hoy >= LIMITE_VALIDACIONES_DIA)
      return {
        ok: false,
        codigo: 'LIMITE',
        error: 'Llegaste al límite de validaciones de hoy.',
      };
    await this.prisma.validacionBeta.create({
      data: {
        correo: c,
        nombre: d.nombre,
        ficha: d.ficha,
        decision: d.decision,
        motivo: d.motivo || null,
        version: d.version,
      },
    });
    return { ok: true };
  }

  /** Para la app: validaciones que todavía no se publican (pendientes o en un PR abierto). */
  async abiertas() {
    const filas = await this.prisma.validacionBeta.findMany({
      where: { estadoPr: { in: ['pendiente', 'en PR'] } },
      orderBy: { fecha: 'asc' },
    });
    return {
      ok: true,
      pendientes: filas.map((f) => ({
        ficha: f.ficha,
        decision: f.decision,
        nombre: f.nombre,
      })),
    };
  }

  /** Para la acción de GitHub: las que aún no van en un PR. `fila` es el id (antes era la fila de la hoja). */
  async pendientes() {
    const filas = await this.prisma.validacionBeta.findMany({
      where: { estadoPr: 'pendiente' },
      orderBy: { fecha: 'asc' },
    });
    return {
      ok: true,
      validaciones: filas.map((f) => ({
        fila: f.id,
        fecha: f.fecha.toISOString(),
        nombre: f.nombre,
        correo: f.correo,
        ficha: f.ficha,
        decision: f.decision,
        motivo: f.motivo ?? '',
      })),
    };
  }

  async marcar(filas: number[], pr: string) {
    const r = await this.prisma.validacionBeta.updateMany({
      where: { id: { in: filas }, estadoPr: 'pendiente' },
      data: { estadoPr: 'en PR', pr },
    });
    return { ok: true, marcadas: r.count };
  }
}
