// Genera el catálogo que la beta web empaqueta: las fichas del repo, su estado
// de revisión y las fotos comprimidas. La beta no consulta la API ni la BD.
// Uso: pnpm --filter @compuzells/db catalogo:beta [-- --check]
//   --check falla si el catálogo empaquetado no coincide con las fichas del repo.
import { existsSync, mkdirSync, readdirSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema, type FichaModelo } from '@compuzells/core';
import sharp from 'sharp';

const repo = resolve(__dirname, '..', '..', '..');
const fichasDir = resolve(repo, 'packages/db/catalogo/fichas');
const estadosPath = resolve(repo, 'packages/db/catalogo/estado-fichas.json');
// Fichas recién agregadas y su fecha: la app les pone "Nuevo" hasta que cada técnico las ve.
const nuevasPath = resolve(repo, 'packages/db/catalogo/fichas-nuevas.json');
const fotosPath = resolve(repo, 'imagenes/fichas_tecnicas.json');
const mapeoPath = resolve(repo, 'imagenes/_datos/mapeo-catalogo.json');
const salidaJson = resolve(repo, 'apps/mobile/src/beta/catalogo-beta.json');
const salidaFotos = resolve(repo, 'apps/mobile/public/catalogo-beta/fotos');
// Las funciones de Pages solo necesitan el estado de cada ficha; va como módulo TS
// porque el empaquetador de Pages no acepta importar JSON con `with { type: 'json' }`.
const salidaEstados = resolve(repo, 'apps/mobile/functions/_lib/estados.generado.ts');

export type EstadoFicha = 'EN_REVISION' | 'VALIDADA' | 'RECHAZADA';
/** validadoPor es quien decidió (validó o rechazó); motivo solo en rechazos. */
export interface EstadoRegistrado { estado: EstadoFicha; validadoPor?: string; fecha?: string; motivo?: string }
interface FotoFuente { slug: string; marca: string; modelo_sku: string; descripcion: string; especificaciones: string[]; imagen_local: string; fuente: string }
interface Mapeo { slug: string; clasificacion: string; tipo: string }

const ALIMENTACION = 'Alimentación eléctrica';
const ETIQUETA_ROL: Record<string, string> = {
  'linea-ca': 'Línea CA', 'linea-cd': 'Línea CD', toma: 'Tomas y contactos', eliminador: 'Eliminador',
  'inyector-fuente': 'Inyector PoE', 'convertidor-cd': 'Convertidor CD', inversor: 'Inversor',
};
const slugTexto = (texto: string) => texto.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

function leerJson<T>(ruta: string): T { return JSON.parse(readFileSync(ruta, 'utf8')) as T; }

export function cargarFichas(): FichaModelo[] {
  return readdirSync(fichasDir).filter(nombre => nombre.endsWith('.json')).sort().map(nombre => {
    const ficha = FichaModeloSchema.parse(leerJson(resolve(fichasDir, nombre)));
    if (`${ficha.id}.json` !== nombre) throw new Error(`${nombre}: el id de la ficha es ${ficha.id}`);
    return ficha;
  });
}

export function construirCatalogo(fichas: FichaModelo[], estados: Record<string, EstadoRegistrado>,
  fotos: Map<string, FotoFuente>, mapeo: Map<string, Mapeo>, nuevas: Record<string, string> = {}) {
  const clasificaciones = new Map<string, { id: string; label: string }>();
  const tipos: Record<string, { id: string; label: string }[]> = {};
  const deviceModels: Record<string, unknown> = {};
  const fichasPorModelo: Record<string, FichaModelo> = {};
  for (const ficha of fichas) {
    const foto = fotos.get(ficha.id);
    const fila = mapeo.get(ficha.id);
    const clasificacion = fila?.clasificacion ?? ALIMENTACION;
    const tipo = fila?.tipo ?? ETIQUETA_ROL[ficha.rol] ?? ficha.rol;
    const clasificacionId = `cat-${slugTexto(clasificacion)}`;
    const tipoId = `${clasificacionId}--${slugTexto(tipo)}`;
    clasificaciones.set(clasificacionId, { id: clasificacionId, label: clasificacion });
    if (!(tipos[clasificacionId] ??= []).some(t => t.id === tipoId)) tipos[clasificacionId].push({ id: tipoId, label: tipo });
    const estado = estados[ficha.id];
    if (!estado) throw new Error(`${ficha.id}: falta en estado-fichas.json`);
    if (!['EN_REVISION', 'VALIDADA', 'RECHAZADA'].includes(estado.estado)) throw new Error(`${ficha.id}: estado ${estado.estado} no válido`);
    deviceModels[ficha.id] = {
      id: ficha.id, slug: ficha.id, name: foto?.descripcion ?? ficha.modelo, classificationId: clasificacionId, typeId: tipoId,
      brand: foto?.marca ?? ficha.marca ?? 'Genérico', model: foto?.modelo_sku ?? ficha.modelo,
      photo: foto ? `/catalogo-beta/fotos/${ficha.id}.webp` : undefined,
      specifications: foto?.especificaciones ?? [], source: foto?.fuente ?? ficha.fidelidad.fuente, mvp: true,
      fichaEstado: estado.estado, generico: ficha.id.includes('generico'),
      validadoPor: estado.validadoPor, validadoEn: estado.fecha, motivoRechazo: estado.motivo,
      nuevaDesde: nuevas[ficha.id],
    };
    fichasPorModelo[ficha.id] = ficha;
  }
  for (const slug of Object.keys(estados)) {
    if (!fichasPorModelo[slug]) throw new Error(`estado-fichas.json: ${slug} no tiene ficha`);
  }
  for (const [slug, fecha] of Object.entries(nuevas)) {
    if (!fichasPorModelo[slug]) throw new Error(`fichas-nuevas.json: ${slug} no tiene ficha`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(fecha)) throw new Error(`fichas-nuevas.json: ${slug} debe tener fecha AAAA-MM-DD`);
  }
  const porNombre = (a: { label: string }, b: { label: string }) => a.label.localeCompare(b.label, 'es');
  Object.values(tipos).forEach(lista => lista.sort(porNombre));
  return {
    formato: 1,
    deviceModels,
    classifications: [...clasificaciones.values()].sort(porNombre),
    deviceTypesByClassification: tipos,
    fichas: fichasPorModelo,
  };
}

export function moduloEstados(modelos: Record<string, { fichaEstado: string }>) {
  const filas = Object.keys(modelos).sort().map(slug => `  ${JSON.stringify(slug)}: ${JSON.stringify(modelos[slug].fichaEstado)},`);
  return `// Generado por \`pnpm --filter @compuzells/db catalogo:beta\`; no editar a mano.\nexport const estadosFichas: Record<string, string> = {\n${filas.join('\n')}\n};\n`;
}

async function main() {
  const check = process.argv.includes('--check');
  const fichas = cargarFichas();
  const estados = leerJson<Record<string, EstadoRegistrado>>(estadosPath);
  const fotos = new Map(leerJson<FotoFuente[]>(fotosPath).map(f => [f.slug, f]));
  const mapeo = new Map(leerJson<Mapeo[]>(mapeoPath).map(m => [m.slug, m]));
  const nuevas = existsSync(nuevasPath) ? leerJson<Record<string, string>>(nuevasPath) : {};
  const catalogo = construirCatalogo(fichas, estados, fotos, mapeo, nuevas);
  const texto = `${JSON.stringify(catalogo, null, 2)}\n`;
  const estadosFn = moduloEstados(catalogo.deviceModels as Record<string, { fichaEstado: string }>);
  const faltanFotos = fichas.filter(f => fotos.has(f.id) && !existsSync(resolve(salidaFotos, `${f.id}.webp`))).map(f => f.id);

  if (check) {
    const actual = existsSync(salidaJson) ? readFileSync(salidaJson, 'utf8') : '';
    const actualFn = existsSync(salidaEstados) ? readFileSync(salidaEstados, 'utf8') : '';
    if (actual !== texto || actualFn !== estadosFn || faltanFotos.length) {
      console.error('El catálogo de la beta no coincide con las fichas del repo. Corre: pnpm --filter @compuzells/db catalogo:beta');
      if (faltanFotos.length) console.error(`Fotos faltantes: ${faltanFotos.join(', ')}`);
      process.exitCode = 1;
      return;
    }
    console.log(`Catálogo de la beta al día: ${fichas.length} fichas.`);
    return;
  }

  mkdirSync(salidaFotos, { recursive: true });
  mkdirSync(resolve(salidaJson, '..'), { recursive: true });
  for (const ficha of fichas) {
    const foto = fotos.get(ficha.id);
    if (!foto) continue;
    const destino = resolve(salidaFotos, `${ficha.id}.webp`);
    const origen = resolve(repo, 'imagenes', foto.imagen_local);
    await sharp(origen).rotate().resize({ width: 480, withoutEnlargement: true }).webp({ quality: 75 }).toFile(destino);
  }
  writeFileSync(salidaJson, texto);
  writeFileSync(salidaEstados, estadosFn);
  console.log(`Catálogo de la beta: ${fichas.length} fichas, ${fichas.filter(f => fotos.has(f.id)).length} fotos.`);
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/generar-catalogo-beta.ts')) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
