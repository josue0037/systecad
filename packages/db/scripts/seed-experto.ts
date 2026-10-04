import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

loadEnv({ path: resolve(__dirname, '../.env') });
const password = process.env.SEED_ADMIN_PASSWORD;
const url = process.env.DIRECT_URL || process.env.DATABASE_URL;
if (!password) throw new Error('Define SEED_ADMIN_PASSWORD para crear el usuario experto local');
if (!url || !['localhost', '127.0.0.1'].includes(new URL(url).hostname))
  throw new Error('Este seed solo se ejecuta contra la base local');

async function main() {
  const prisma = new PrismaClient();
  try {
    const rol = await prisma.rol.upsert({ where: { nombre: 'TECNICO_EXPERTO' }, create: { nombre: 'TECNICO_EXPERTO' }, update: {} });
    const existente = await prisma.usuario.findUnique({ where: { email: 'experto@compuzells.local' } });
    if (existente && existente.rolId !== rol.id) throw new Error('El correo experto@compuzells.local ya pertenece a otro rol');
    if (!existente) await prisma.usuario.create({ data: {
      nombre: 'Técnico Experto', email: 'experto@compuzells.local',
      passwordHash: await hash(password, 12), rolId: rol.id,
    } });
    console.log(existente ? 'Usuario experto local ya existe' : 'Usuario experto local creado');
  } finally { await prisma.$disconnect(); }
}

main().catch(error => { console.error(error); process.exitCode = 1; });
