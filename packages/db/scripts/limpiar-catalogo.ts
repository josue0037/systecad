import { createHash } from 'node:crypto';
import { mkdir, readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { spawnSync } from 'node:child_process';
import { Prisma, PrismaClient } from '@prisma/client';
import { config as loadEnv } from 'dotenv';

const dbRoot = resolve(__dirname, '..');
const repoRoot = resolve(dbRoot, '..', '..');
const mapeoPath = resolve(repoRoot, 'imagenes', '_datos', 'mapeo-catalogo.json');
const respaldoDir = 'D:\\compuzells-db-backups';

type Cliente = PrismaClient | Prisma.TransactionClient;
type Modelo = { id: string; slug: string | null; nombre: string; clasificacionId: string; tipoId: string };
type Entrada = { id: string; nombre: string; padreId: string | null };

export function seleccionarSobrantes(modelos: Modelo[], entradas: Entrada[], slugs: ReadonlySet<string>) {
  const conservar = modelos.filter(m => m.slug && slugs.has(m.slug));
  const quitar = modelos.filter(m => !m.slug || !slugs.has(m.slug));
  const entradasConservar = new Set(conservar.flatMap(m => [m.clasificacionId, m.tipoId]));
  for (const e of entradas) if (entradasConservar.has(e.id) && e.padreId) entradasConservar.add(e.padreId);
  const tipos = entradas.filter(e => e.padreId && !entradasConservar.has(e.id));
  const categorias = entradas.filter(e => !e.padreId && !entradasConservar.has(e.id));
  return { conservar, quitar, tipos, categorias };
}

async function prepararPlan(db: Cliente, slugs: ReadonlySet<string>) {
  const [modelos, entradas] = await Promise.all([
    db.modeloCatalogoGeneral.findMany({ select: { id: true, slug: true, nombre: true, clasificacionId: true, tipoId: true }, orderBy: { id: 'asc' } }),
    db.entradaCatalogoGeneral.findMany({ select: { id: true, nombre: true, padreId: true }, orderBy: { id: 'asc' } }),
  ]);
  const seleccion = seleccionarSobrantes(modelos, entradas, slugs);
  if (seleccion.conservar.length !== slugs.size) throw new Error(`Se esperaban ${slugs.size} modelos mapeados; hay ${seleccion.conservar.length}. Ejecute primero catalogo:importar.`);
  const referencias = await db.modeloDispositivoTopologia.findMany({
    where: { catalogoGeneralId: { in: seleccion.quitar.map(m => m.id) } },
    select: { id: true, catalogoGeneralId: true, diagramaId: true, diagrama: { select: { nombre: true, nodo: { select: { id: true, nombreNodo: true } } } } },
    orderBy: { id: 'asc' },
  });
  const instancias = await db.dispositivoTopologia.findMany({
    where: { modeloId: { in: referencias.map(r => r.id) } },
    select: { id: true, modeloId: true, diagramaId: true, numeroSerie: true, deleted_at: true }, orderBy: { id: 'asc' },
  });
  const ids = instancias.map(i => i.id);
  const [conexiones, enlaces] = await Promise.all([
    db.conexionTopologia.findMany({ where: { OR: [{ dispositivoOrigenId: { in: ids } }, { dispositivoDestinoId: { in: ids } }] },
      select: { id: true, diagramaId: true, dispositivoOrigenId: true, dispositivoDestinoId: true, deleted_at: true }, orderBy: { id: 'asc' } }),
    db.enlaceInternodo.findMany({ where: { OR: [{ instanciaEmisoraId: { in: ids } }, { instanciaReceptoraId: { in: ids } }] },
      select: { id: true, tipoMedio: true, instanciaEmisoraId: true, instanciaReceptoraId: true,
        nodoOrigen: { select: { id: true, nombreNodo: true } }, nodoDestino: { select: { id: true, nombreNodo: true } } }, orderBy: { id: 'asc' } }),
  ]);
  const reportes = await db.reporte.findMany({ where: { enlaceId: { in: enlaces.map(e => e.id) } }, select: { id: true, enlaceId: true } });
  const detalle = seleccion.quitar.map(m => ({
    id: m.id, slug: m.slug, nombre: m.nombre,
    referencias: referencias.filter(r => r.catalogoGeneralId === m.id).map(r => ({
      id: r.id, nodo: r.diagrama.nodo.nombreNodo, nodoId: r.diagrama.nodo.id,
      diagrama: r.diagrama.nombre, diagramaId: r.diagramaId,
      instancias: instancias.filter(i => i.modeloId === r.id).map(i => ({
        id: i.id, serie: i.numeroSerie, borrada: !!i.deleted_at,
        conexiones: conexiones.filter(c => c.dispositivoOrigenId === i.id || c.dispositivoDestinoId === i.id)
          .map(c => ({ id: c.id, diagramaId: c.diagramaId, borrada: !!c.deleted_at, origenId: c.dispositivoOrigenId, destinoId: c.dispositivoDestinoId })),
        enlaces: enlaces.filter(e => e.instanciaEmisoraId === i.id || e.instanciaReceptoraId === i.id)
          .map(e => ({ id: e.id, tipo: e.tipoMedio, origen: e.nodoOrigen.nombreNodo, destino: e.nodoDestino.nombreNodo,
            origenId: e.instanciaEmisoraId, destinoId: e.instanciaReceptoraId })),
      })),
    })),
  }));
  const idsPlan = {
    modelos: seleccion.quitar.map(m => m.id), referencias: referencias.map(r => r.id),
    instancias: ids, conexiones: conexiones.map(c => c.id), enlaces: enlaces.map(e => e.id),
    tipos: seleccion.tipos.map(e => e.id), categorias: seleccion.categorias.map(e => e.id),
    reportes: reportes.map(r => r.id).sort(),
  };
  const huella = createHash('sha256').update(JSON.stringify(idsPlan)).digest('hex');
  return { huella, modelos: detalle, tipos: seleccion.tipos, categorias: seleccion.categorias,
    reportesAConservar: reportes, ids: idsPlan,
    despues: { modelos: seleccion.conservar.length, categorias: entradas.filter(e => !e.padreId).length - seleccion.categorias.length,
      tipos: entradas.filter(e => e.padreId).length - seleccion.tipos.length } };
}

async function respaldar(url: URL) {
  await mkdir(respaldoDir, { recursive: true });
  const fecha = new Date().toISOString().replace(/[:.]/g, '-');
  const archivo = resolve(respaldoDir, `compuzells-before-catalogo-clean-${fecha}.dump`);
  const puerto = url.port || '5432';
  const resultado = spawnSync('pg_dump', ['-Fc', '-h', url.hostname, '-p', puerto, '-U', decodeURIComponent(url.username), '-d', url.pathname.slice(1), '-f', archivo], {
    env: { ...process.env, PGPASSWORD: decodeURIComponent(url.password) }, encoding: 'utf8', windowsHide: true,
  });
  if (resultado.error || resultado.status !== 0) throw new Error(`Falló pg_dump: ${resultado.error?.message ?? resultado.stderr}`);
  return archivo;
}

async function main() {
  loadEnv({ path: resolve(dbRoot, '.env') });
  const url = new URL(process.env.DIRECT_URL || process.env.DATABASE_URL || '');
  if (!['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('La limpieza solo se permite contra la base local');
  const slugs = new Set((JSON.parse(await readFile(mapeoPath, 'utf8')) as { slug: string }[]).map(x => x.slug));
  if (slugs.size !== 77) throw new Error('El mapeo debe contener exactamente 77 slugs únicos');
  const aplicar = process.argv.includes('--aplicar');
  const confirmar = process.argv.find(x => x.startsWith('--confirmar='))?.slice('--confirmar='.length);
  const db = new PrismaClient();
  try {
    const plan = await prepararPlan(db, slugs);
    console.log(JSON.stringify({ modo: aplicar ? 'aplicar' : 'simulacion', ...plan }, null, 2));
    if (!aplicar) return;
    if (!confirmar || confirmar !== plan.huella) throw new Error('La lista cambió o falta --confirmar=<huella de la simulación>');
    const respaldo = await respaldar(url);
    console.log(`Respaldo: ${respaldo}`);
    await db.$transaction(async tx => {
      const vigente = await prepararPlan(tx, slugs);
      if (vigente.huella !== confirmar) throw new Error('La lista cambió después del respaldo; se canceló la transacción');
      const ids = vigente.ids;
      if (vigente.reportesAConservar.length) await tx.reporte.updateMany({ where: { id: { in: vigente.reportesAConservar.map(r => r.id) } }, data: { enlaceId: null } });
      await tx.enlaceInternodo.deleteMany({ where: { id: { in: ids.enlaces } } });
      await tx.conexionTopologia.deleteMany({ where: { id: { in: ids.conexiones } } });
      await tx.dispositivoTopologia.deleteMany({ where: { id: { in: ids.instancias } } });
      await tx.modeloDispositivoTopologia.deleteMany({ where: { id: { in: ids.referencias } } });
      await tx.modeloCatalogoGeneral.deleteMany({ where: { id: { in: ids.modelos } } });
      await tx.entradaCatalogoGeneral.deleteMany({ where: { id: { in: ids.tipos } } });
      await tx.entradaCatalogoGeneral.deleteMany({ where: { id: { in: ids.categorias } } });
    }, { isolationLevel: Prisma.TransactionIsolationLevel.Serializable, timeout: 30000 });
    console.log('Limpieza aplicada en una transacción.');
  } finally { await db.$disconnect(); }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/limpiar-catalogo.ts')) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
