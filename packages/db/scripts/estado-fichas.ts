// Lista las fichas del MVP con su estado de revisión.
// Uso: pnpm --filter @compuzells/db exec tsx scripts/estado-fichas.ts
import { resolve } from 'node:path';
import { config as loadEnv } from 'dotenv';
import { PrismaClient } from '@prisma/client';

loadEnv({ path: resolve(__dirname, '..', '.env') });
const prisma = new PrismaClient();

async function main() {
  const filas = await prisma.modeloCatalogoGeneral.findMany({
    where: { mvp: true },
    select: { slug: true, fichaEstado: true, fichaVersion: true, motivoRechazo: true },
    orderBy: { slug: 'asc' },
  });
  console.table(filas);
  const conteo: Record<string, number> = {};
  for (const f of filas) conteo[f.fichaEstado] = (conteo[f.fichaEstado] ?? 0) + 1;
  console.log('Total MVP:', filas.length, conteo);
}

main().finally(() => prisma.$disconnect());
