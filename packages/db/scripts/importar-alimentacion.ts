import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Prisma, PrismaClient } from '@prisma/client';
import { FichaModeloSchema } from '@compuzells/core';
import { config as loadEnv } from 'dotenv';

const root = resolve(__dirname, '..');
const fichasDir = resolve(root, 'catalogo/fichas');
const slugs = [
  'linea-cfe', 'linea-cd-bateria-solar', 'contacto-doble', 'regleta-6-tomas',
  'bloque-distribucion-cd-6', 'eliminador-cd-generico', 'inyector-poe-fuente-generico',
  'convertidor-cd-12-24', 'convertidor-cd-12-9', 'eliminador-hex-s-24v-1-2a',
  'eliminador-rb4011-24v-1-5a', 'eliminador-tl-wr840n-9v-0-6a',
  'inyector-litebeam-m5-24v-0-2a', 'inyector-powerbeam-m2-24v-0-5a',
  'inyector-cambium-force130-24v', 'inyector-cambium-epmp3000-56v',
  'inyector-cambium-force4625-56v', 'inversor-contactos-12v-300w',
];
type Ficha = ReturnType<typeof FichaModeloSchema.parse>;

export async function cargarFichasAlimentacion(): Promise<Ficha[]> {
  return Promise.all(slugs.map(async slug => {
    const ficha = FichaModeloSchema.parse(JSON.parse(await readFile(resolve(fichasDir, `${slug}.json`), 'utf8')));
    if (ficha.id !== slug) throw new Error(`ID diferente al archivo: ${slug}`);
    return ficha;
  }));
}

export async function importarFichasAlimentacion(prisma: PrismaClient, fichas: Ficha[], aplicar = false) {
  const resultados: { slug: string; accion: string }[] = [];
  const categoriaClave = 'category\x1falimentación eléctrica';
  const categoria = await prisma.entradaCatalogoGeneral.findUnique({ where: { clave: categoriaClave } });
  if (!categoria && !aplicar) return fichas.map(ficha => ({ slug: ficha.id, accion: 'crearía categoría, tipo y modelo' }));
  const categoriaId = categoria?.id ?? (await prisma.entradaCatalogoGeneral.create({
    data: { clave: categoriaClave, nombre: 'Alimentación eléctrica' },
  })).id;
  for (const ficha of fichas) {
    const tipoClave = `type\x1f${categoriaId}\x1f${ficha.rol}`;
    const tipo = await prisma.entradaCatalogoGeneral.findUnique({ where: { clave: tipoClave } });
    const tipoId = tipo?.id ?? (aplicar ? (await prisma.entradaCatalogoGeneral.create({
      data: { clave: tipoClave, nombre: ficha.rol, padreId: categoriaId },
    })).id : undefined);
    const actual = await prisma.modeloCatalogoGeneral.findUnique({ where: { slug: ficha.id } });
    if (actual?.fichaEstado === 'VALIDADA') {
      resultados.push({ slug: ficha.id, accion: 'conservar ficha validada; revisión manual' });
      continue;
    }
    if (actual?.ficha && isDeepStrictEqual(actual.ficha, ficha)) {
      resultados.push({ slug: ficha.id, accion: 'sin cambios' });
      continue;
    }
    if (!aplicar) {
      resultados.push({ slug: ficha.id, accion: actual ? 'actualizaría ficha' : 'crearía modelo' });
      continue;
    }
    if (!tipoId) throw new Error(`Tipo no creado: ${ficha.rol}`);
    const datos = {
      nombre: ficha.modelo, marca: ficha.marca ?? 'Genérico', modelo: ficha.modelo,
      fuente: ficha.fidelidad.fuente, especificaciones: [] as string[], mvp: true,
      ficha: ficha as unknown as Prisma.InputJsonValue, fichaEstado: 'EN_REVISION' as const,
    };
    if (actual) {
      await prisma.modeloCatalogoGeneral.update({ where: { id: actual.id },
        data: { ...datos, fichaVersion: actual.fichaVersion + 1 } });
    } else {
      await prisma.modeloCatalogoGeneral.create({ data: { ...datos, slug: ficha.id,
        clave: `model\x1f${datos.marca.toLowerCase()}\x1f${ficha.id}`,
        clasificacionId: categoriaId, tipoId, fichaVersion: 1 } });
    }
    resultados.push({ slug: ficha.id, accion: actual ? 'actualizada' : 'creada' });
  }
  return resultados;
}

async function main() {
  const fichas = await cargarFichasAlimentacion();
  if (!process.argv.includes('--dry-run') && !process.argv.includes('--apply')) {
    console.log(JSON.stringify({ validas: fichas.length, ids: fichas.map(ficha => ficha.id) }, null, 2));
    return;
  }
  loadEnv({ path: resolve(root, '.env') });
  const prisma = new PrismaClient();
  try { console.log(JSON.stringify(await importarFichasAlimentacion(prisma, fichas, process.argv.includes('--apply')), null, 2)); }
  finally { await prisma.$disconnect(); }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/importar-alimentacion.ts')) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
