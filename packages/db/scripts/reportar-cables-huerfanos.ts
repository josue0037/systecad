import { resolve } from 'node:path';
import { PrismaClient } from '@prisma/client';
import { config as loadEnv } from 'dotenv';

const NODO_EVIDENCIA = 'QA red completa 2026-10-08';

export async function reportarCablesHuerfanos(prisma: PrismaClient) {
  const cables = await prisma.conexionTopologia.findMany({
    where: { deleted_at: null },
    select: {
      id: true,
      diagrama: { select: { nodo: { select: { nombreNodo: true } } } },
      dispositivoOrigen: { select: { deleted_at: true } },
      dispositivoDestino: { select: { deleted_at: true } },
    },
  });
  const huerfanos = cables.filter(c => c.dispositivoOrigen.deleted_at || c.dispositivoDestino.deleted_at);
  return {
    total: huerfanos.length,
    fueraDeEvidencia: huerfanos.filter(c => c.diagrama.nodo.nombreNodo !== NODO_EVIDENCIA).length,
    evidenciaExcluida: huerfanos.filter(c => c.diagrama.nodo.nombreNodo === NODO_EVIDENCIA).length,
    cables: huerfanos.map(c => ({ id: c.id, nodo: c.diagrama.nodo.nombreNodo,
      evidenciaExcluida: c.diagrama.nodo.nombreNodo === NODO_EVIDENCIA })),
  };
}

async function main() {
  loadEnv({ path: resolve(__dirname, '..', '.env') });
  const prisma = new PrismaClient();
  try { console.log(JSON.stringify(await reportarCablesHuerfanos(prisma), null, 2)); }
  finally { await prisma.$disconnect(); }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/reportar-cables-huerfanos.ts')) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
