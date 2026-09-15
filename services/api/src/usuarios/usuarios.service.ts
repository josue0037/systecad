import { Injectable, NotFoundException } from '@nestjs/common';
import * as bcrypt from 'bcryptjs';
import { Prisma } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { CreateUsuarioDto } from './dto/create-usuario.dto';
import { UpdateUsuarioDto } from './dto/update-usuario.dto';

const vivos: Prisma.UsuarioWhereInput = { deleted_at: null };

// select público: NUNCA incluye passwordHash
const USUARIO_SELECT = {
  id: true,
  nombre: true,
  email: true,
  rolId: true,
  estado: true,
  rol: { select: { id: true, nombre: true } },
  created_at: true,
  updated_at: true,
  deleted_at: true,
} satisfies Prisma.UsuarioSelect;

// Select/resultado público: NUNCA incluye passwordHash
export interface PublicUsuario extends Record<string, unknown> {
  id: string;
  nombre: string;
  email: string;
  rolId: string;
  estado: string;
  rol: { id: string; nombre: string } | null;
}

@Injectable()
export class UsuariosService {
  constructor(private readonly prisma: PrismaService) {}

  async create(dto: CreateUsuarioDto) {
    const { password, ...rest } = dto;
    const hash = await bcrypt.hash(password, 10);
    return this.prisma.usuario.create({
      data: { ...rest, passwordHash: hash },
      select: USUARIO_SELECT,
    });
  }

  findAll(): Promise<PublicUsuario[]> {
    return this.prisma.usuario.findMany({
      where: { ...vivos },
      orderBy: { created_at: 'desc' },
      select: USUARIO_SELECT,
    });
  }

  async findOne(id: string): Promise<PublicUsuario> {
    const usuario = await this.prisma.usuario.findFirst({
      where: { id, ...vivos },
      select: USUARIO_SELECT,
    });
    if (!usuario) throw new NotFoundException('Usuario no encontrado');
    return usuario;
  }

  async update(id: string, dto: UpdateUsuarioDto) {
    await this.findOne(id);
    const { password, ...rest } = dto;
    const data = password
      ? { ...rest, passwordHash: await bcrypt.hash(password, 10) }
      : rest;
    return this.prisma.usuario.update({
      where: { id },
      data,
      select: USUARIO_SELECT,
    });
  }

  async remove(id: string) {
    await this.findOne(id);
    // Soft delete: se conserva para sincronización offline (se replica el borrado)
    await this.prisma.usuario.update({
      where: { id },
      data: { deleted_at: new Date() },
    });
    return { eliminado: true };
  }
}