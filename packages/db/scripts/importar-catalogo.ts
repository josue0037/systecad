import { existsSync } from 'node:fs';
import { readFile } from 'node:fs/promises';
import { resolve, sep } from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Prisma, PrismaClient } from '@prisma/client';
import { FichaModeloSchema } from '@compuzells/core';
import { config as loadEnv } from 'dotenv';
import sharp from 'sharp';
import { validatePhotoData } from '../src/photo';

const dbRoot = resolve(__dirname, '..');
const repoRoot = resolve(dbRoot, '..', '..');
const fotosPath = resolve(repoRoot, 'imagenes', 'fichas_tecnicas.json');
const mapeoPath = resolve(repoRoot, 'imagenes', '_datos', 'mapeo-catalogo.json');
const fichasDir = resolve(dbRoot, 'catalogo', 'fichas');
const imagenesDir = resolve(repoRoot, 'imagenes');

interface FotoFuente {
  slug: string;
  marca: string;
  modelo_sku: string;
  descripcion: string;
  especificaciones: string[];
  imagen_local: string;
  fuente: string;
}
interface Mapeo { slug: string; clasificacion: string; tipo: string; mvp: boolean }
export interface EntradaImportacion { foto: FotoFuente; mapeo: Mapeo; imagen: string; ficha?: Prisma.InputJsonValue }
export interface ReporteImportacion {
  creados: number;
  completados: number;
  sinCambios: number;
  errores: string[];
  categoriasCreadas: number;
  tiposCreados: number;
  dryRun: boolean;
  fichasAgregadas: string[];
  fichasActualizadas: string[];
  requierenRevisionManual: string[];
}

const normalizar = (valor: string) => valor.trim().replace(/\s+/g, ' ').toLowerCase();
export const claveCategoria = (nombre: string) => ['category', normalizar(nombre)].join('\x1f');
export const claveTipo = (categoriaId: string, nombre: string) => ['type', categoriaId, normalizar(nombre)].join('\x1f');
export const claveModelo = (marca: string, modelo: string, nombre: string) =>
  normalizar(marca) && normalizar(modelo)
    ? ['model', normalizar(marca), normalizar(modelo)].join('\x1f')
    : ['name', normalizar(nombre), normalizar(marca), normalizar(modelo)].join('\x1f');

function rutaImagen(relativa: string): string {
  const absoluta = resolve(imagenesDir, relativa);
  if (!absoluta.startsWith(imagenesDir + sep)) throw new Error(`Ruta de imagen fuera de imagenes/: ${relativa}`);
  return absoluta;
}

export async function prepararFoto(archivo: string): Promise<string> {
  const bytes = await sharp(archivo).rotate().resize({ width: 800, withoutEnlargement: true }).webp({ quality: 80 }).toBuffer();
  const imagen = `data:image/webp;base64,${bytes.toString('base64')}`;
  validatePhotoData(imagen);
  return imagen;
}

export function validarFicha(valor: unknown): Prisma.InputJsonValue {
  const parse = FichaModeloSchema.safeParse(valor);
  if (!parse.success) throw new Error(`ficha inválida: ${parse.error.issues.map(issue => `${issue.path.join('.')}: ${issue.message}`).join('; ')}`);
  return parse.data as unknown as Prisma.InputJsonValue;
}

export async function cargarEntradas(): Promise<{ entradas: EntradaImportacion[]; errores: string[] }> {
  const fotos = JSON.parse(await readFile(fotosPath, 'utf8')) as FotoFuente[];
  const mapeo = JSON.parse(await readFile(mapeoPath, 'utf8')) as Mapeo[];
  const errores: string[] = [];
  const porSlug = new Map<string, Mapeo>();
  for (const fila of mapeo) {
    if (porSlug.has(fila.slug)) errores.push(`Mapeo duplicado: ${fila.slug}`);
    porSlug.set(fila.slug, fila);
  }
  const slugs = new Set<string>();
  const entradas: EntradaImportacion[] = [];
  for (const foto of fotos) {
    try {
      if (slugs.has(foto.slug)) throw new Error('slug duplicado en fichas_tecnicas.json');
      slugs.add(foto.slug);
      const fila = porSlug.get(foto.slug);
      if (!fila) throw new Error('sin mapeo de clasificación y tipo');
      if (!foto.marca?.trim() || !foto.modelo_sku?.trim() || !foto.descripcion?.trim() ||
          !foto.fuente?.trim() || !fila.clasificacion?.trim() || !fila.tipo?.trim() ||
          !Array.isArray(foto.especificaciones) || !foto.especificaciones.length) throw new Error('datos obligatorios incompletos');
      const imagen = await prepararFoto(rutaImagen(foto.imagen_local));
      const archivoFicha = resolve(fichasDir, `${foto.slug}.json`);
      let ficha: Prisma.InputJsonValue | undefined;
      if (existsSync(archivoFicha)) {
        ficha = validarFicha(JSON.parse(await readFile(archivoFicha, 'utf8')));
      }
      entradas.push({ foto, mapeo: fila, imagen, ficha });
    } catch (error) { errores.push(`${foto.slug}: ${(error as Error).message}`); }
  }
  for (const fila of mapeo) if (!slugs.has(fila.slug)) errores.push(`Mapeo sin modelo: ${fila.slug}`);
  return { entradas, errores };
}

export async function importarCatalogo(
  prisma: PrismaClient,
  entradas: EntradaImportacion[],
  dryRun = false,
  actualizarFichas = false,
): Promise<ReporteImportacion> {
  const reporte: ReporteImportacion = { creados: 0, completados: 0, sinCambios: 0, errores: [], categoriasCreadas: 0, tiposCreados: 0, dryRun, fichasAgregadas: [], fichasActualizadas: [], requierenRevisionManual: [] };
  const categorias = new Map<string, string>();
  const tipos = new Map<string, string>();
  for (const { foto, mapeo, imagen, ficha } of entradas) {
    try {
      const categoriaClave = claveCategoria(mapeo.clasificacion);
      let categoriaId = categorias.get(categoriaClave);
      if (!categoriaId) {
        const actual = await prisma.entradaCatalogoGeneral.findUnique({ where: { clave: categoriaClave } });
        if (actual) categoriaId = actual.id;
        else {
          categoriaId = dryRun ? `dry-category-${reporte.categoriasCreadas}` :
            (await prisma.entradaCatalogoGeneral.create({ data: { clave: categoriaClave, nombre: mapeo.clasificacion } })).id;
          reporte.categoriasCreadas++;
        }
        categorias.set(categoriaClave, categoriaId);
      }
      const tipoClave = claveTipo(categoriaId, mapeo.tipo);
      let tipoId = tipos.get(tipoClave);
      if (!tipoId) {
        const actual = await prisma.entradaCatalogoGeneral.findUnique({ where: { clave: tipoClave } });
        if (actual) tipoId = actual.id;
        else {
          tipoId = dryRun ? `dry-type-${reporte.tiposCreados}` :
            (await prisma.entradaCatalogoGeneral.create({ data: { clave: tipoClave, nombre: mapeo.tipo, padreId: categoriaId } })).id;
          reporte.tiposCreados++;
        }
        tipos.set(tipoClave, tipoId);
      }
      const clave = claveModelo(foto.marca, foto.modelo_sku, foto.descripcion);
      const actual = await prisma.modeloCatalogoGeneral.findUnique({ where: { slug: foto.slug } }) ??
        await prisma.modeloCatalogoGeneral.findUnique({ where: { clave } });
      if (!actual) {
        if (!dryRun) await prisma.modeloCatalogoGeneral.create({ data: {
          clave, slug: foto.slug, nombre: foto.descripcion, clasificacionId: categoriaId, tipoId,
          marca: foto.marca, modelo: foto.modelo_sku, especificaciones: foto.especificaciones,
          fuente: foto.fuente, foto: imagen, mvp: mapeo.mvp,
          ...(ficha ? { ficha, fichaEstado: 'EN_REVISION', fichaVersion: 1 } : {}),
        } });
        reporte.creados++;
        if (ficha) reporte.fichasAgregadas.push(foto.slug);
        continue;
      }
      if (actual.slug && actual.slug !== foto.slug) throw new Error(`clave de modelo ya asociada a ${actual.slug}`);
      const cambios: Prisma.ModeloCatalogoGeneralUncheckedUpdateInput = {};
      if (!actual.slug) cambios.slug = foto.slug;
      if (!actual.marca?.trim()) cambios.marca = foto.marca;
      if (!actual.modelo?.trim()) cambios.modelo = foto.modelo_sku;
      if (!actual.foto) cambios.foto = imagen;
      if (!actual.fuente?.trim()) cambios.fuente = foto.fuente;
      if (!Array.isArray(actual.especificaciones) || !actual.especificaciones.length) cambios.especificaciones = foto.especificaciones;
      if (mapeo.mvp && !actual.mvp) cambios.mvp = true;
      if (!actual.ficha && ficha) {
        Object.assign(cambios, { ficha, fichaEstado: 'EN_REVISION', fichaVersion: Math.max(actual.fichaVersion, 1) });
        reporte.fichasAgregadas.push(foto.slug);
      }
      if (actualizarFichas && ficha && actual.ficha && !isDeepStrictEqual(actual.ficha, ficha)) {
        if (actual.fichaEstado === 'VALIDADA') reporte.requierenRevisionManual.push(foto.slug);
        else {
          Object.assign(cambios, { ficha, fichaEstado: 'EN_REVISION', fichaVersion: actual.fichaVersion + 1,
            fichaEditadaPorId: null, validadoPorId: null, validadoEn: null, motivoRechazo: null });
          reporte.fichasActualizadas.push(foto.slug);
        }
      }
      if (Object.keys(cambios).length) {
        if (!dryRun) await prisma.modeloCatalogoGeneral.update({ where: { id: actual.id }, data: cambios });
        reporte.completados++;
      } else reporte.sinCambios++;
    } catch (error) { reporte.errores.push(`${foto.slug}: ${(error as Error).message}`); }
  }
  return reporte;
}

async function main() {
  loadEnv({ path: resolve(dbRoot, '.env') });
  const dryRun = process.argv.includes('--dry-run');
  const actualizarFichas = process.argv.includes('--actualizar-fichas');
  const { entradas, errores } = await cargarEntradas();
  if (errores.length) {
    console.error(JSON.stringify({ dryRun, creados: 0, completados: 0, sinCambios: 0, errores }, null, 2));
    process.exitCode = 1;
    return;
  }
  const prisma = new PrismaClient();
  try {
    const reporte = await importarCatalogo(prisma, entradas, dryRun, actualizarFichas);
    console.log(JSON.stringify(reporte, null, 2));
    if (reporte.errores.length) process.exitCode = 1;
  } finally { await prisma.$disconnect(); }
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/importar-catalogo.ts')) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
