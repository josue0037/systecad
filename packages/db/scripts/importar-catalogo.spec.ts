import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import { test } from 'node:test';
import type { PrismaClient } from '@prisma/client';
import { validatePhotoData } from '../src/photo';
import { cargarEntradas, claveCategoria, claveModelo, claveTipo, importarCatalogo, prepararFoto, validarFicha, type EntradaImportacion } from './importar-catalogo';

function memoria() {
  const entradas = new Map<string, any>();
  const modelos = new Map<string, any>();
  let writes = 0;
  const db = {
    entradaCatalogoGeneral: {
      findUnique: async ({ where }: any) => entradas.get(where.clave),
      create: async ({ data }: any) => {
        writes++;
        const row = { id: `e-${entradas.size}`, ...data };
        entradas.set(row.clave, row);
        return row;
      },
    },
    modeloCatalogoGeneral: {
      findUnique: async ({ where }: any) => where.slug
        ? [...modelos.values()].find(row => row.slug === where.slug)
        : [...modelos.values()].find(row => row.clave === where.clave),
      create: async ({ data }: any) => {
        writes++;
        const row = { id: `m-${modelos.size}`, fichaVersion: 0, especificaciones: [], ...data };
        modelos.set(row.id, row);
        return row;
      },
      update: async ({ where, data }: any) => {
        writes++;
        const row = { ...modelos.get(where.id), ...data };
        modelos.set(where.id, row);
        return row;
      },
    },
  } as unknown as PrismaClient;
  return { db, entradas, modelos, get writes() { return writes; } };
}

const entrada = (slug: string): EntradaImportacion => ({
  foto: { slug, marca: 'Marca', modelo_sku: slug, descripcion: `Modelo ${slug}`, especificaciones: ['Dato verificado'], imagen_local: 'energia/panel-longi-hi-mo-x10-540w.png', fuente: 'https://example.com/fuente' },
  mapeo: { slug, clasificacion: 'Energía', tipo: 'Panel solar', mvp: true },
  imagen: 'data:image/webp;base64,prueba',
});

test('mapea claves igual que guardarEntrada y modelKey', () => {
  assert.equal(claveCategoria(' Energía  solar '), 'category\x1fenergía solar');
  assert.equal(claveTipo('c1', ' Panel  solar '), 'type\x1fc1\x1fpanel solar');
  assert.equal(claveModelo(' MARCA ', 'x1 ', 'Nombre'), claveModelo('marca', ' X1', 'Otro nombre'));
});

test('dry-run no escribe; importación posterior es idempotente', async () => {
  const repo = memoria();
  const datos = [entrada('uno'), entrada('dos')];
  const simulacion = await importarCatalogo(repo.db, datos, true);
  assert.deepEqual([simulacion.creados, simulacion.errores.length, repo.writes], [2, 0, 0]);
  const primero = await importarCatalogo(repo.db, datos);
  assert.deepEqual([primero.creados, primero.categoriasCreadas, primero.tiposCreados], [2, 1, 1]);
  const writes = repo.writes;
  const segundo = await importarCatalogo(repo.db, datos);
  assert.deepEqual([segundo.creados, segundo.completados, segundo.sinCambios, segundo.errores.length], [0, 0, 2, 0]);
  assert.equal(repo.writes, writes);
});

test('completa vacíos sin sobrescribir datos del usuario ni duplicar modelo', async () => {
  const repo = memoria();
  const dato = entrada('manual');
  repo.modelos.set('existente', {
    id: 'existente', clave: claveModelo('Marca', 'manual', 'Otra descripción'), slug: null,
    nombre: 'Nombre del usuario', marca: 'Marca del usuario', modelo: 'manual', foto: 'foto del usuario',
    fuente: null, especificaciones: ['Especificación del usuario'], mvp: false, ficha: null, fichaVersion: 0,
  });
  const reporte = await importarCatalogo(repo.db, [dato]);
  assert.deepEqual([reporte.creados, reporte.completados], [0, 1]);
  const row = repo.modelos.get('existente');
  assert.equal(row.slug, 'manual');
  assert.equal(row.nombre, 'Nombre del usuario');
  assert.equal(row.marca, 'Marca del usuario');
  assert.equal(row.foto, 'foto del usuario');
  assert.deepEqual(row.especificaciones, ['Especificación del usuario']);
  assert.equal(row.fuente, dato.foto.fuente);
  assert.equal(row.mvp, true);
});

test('actualiza una ficha EN_REVISION distinta y limpia su validación', async () => {
  const repo = memoria();
  const dato = { ...entrada('revision'), ficha: { id: 'revision', sentido: 'entrada' } };
  await importarCatalogo(repo.db, [dato]);
  const row = [...repo.modelos.values()][0];
  Object.assign(row, { ficha: { id: 'revision' }, fichaEstado: 'EN_REVISION', fichaVersion: 4,
    fichaEditadaPorId: 'editor', validadoPorId: 'experto', validadoEn: new Date(), motivoRechazo: 'previo' });
  const reporte = await importarCatalogo(repo.db, [dato], false, true);
  const actualizado = repo.modelos.get(row.id);
  assert.deepEqual(reporte.fichasActualizadas, ['revision']);
  assert.deepEqual([actualizado.fichaEstado, actualizado.fichaVersion], ['EN_REVISION', 5]);
  assert.deepEqual(actualizado.ficha, dato.ficha);
  assert.deepEqual([actualizado.fichaEditadaPorId, actualizado.validadoPorId, actualizado.validadoEn, actualizado.motivoRechazo],
    [null, null, null, null]);
});

test('ficha igual no genera cambios, incluso con --actualizar-fichas', async () => {
  const repo = memoria();
  const dato = { ...entrada('igual'), ficha: { id: 'igual' } };
  await importarCatalogo(repo.db, [dato]);
  const writes = repo.writes;
  const reporte = await importarCatalogo(repo.db, [dato], false, true);
  assert.deepEqual([reporte.sinCambios, reporte.fichasActualizadas.length, repo.writes], [1, 0, writes]);
});

test('ficha VALIDADA distinta queda intacta y requiere revisión manual', async () => {
  const repo = memoria();
  const dato = { ...entrada('validada'), ficha: { id: 'validada', sentido: 'salida' } };
  await importarCatalogo(repo.db, [dato]);
  const row = [...repo.modelos.values()][0];
  Object.assign(row, { ficha: { id: 'validada' }, fichaEstado: 'VALIDADA', fichaVersion: 3 });
  const writes = repo.writes;
  const reporte = await importarCatalogo(repo.db, [dato], false, true);
  assert.deepEqual(reporte.requierenRevisionManual, ['validada']);
  assert.deepEqual([repo.modelos.get(row.id).fichaEstado, repo.modelos.get(row.id).fichaVersion, repo.writes], ['VALIDADA', 3, writes]);
  assert.deepEqual(repo.modelos.get(row.id).ficha, { id: 'validada' });
});

test('dry-run lista la ficha distinta sin escribir', async () => {
  const repo = memoria();
  const dato = { ...entrada('simulacion'), ficha: { id: 'simulacion', sentido: 'salida' } };
  await importarCatalogo(repo.db, [dato]);
  const row = [...repo.modelos.values()][0];
  row.ficha = { id: 'simulacion' };
  row.fichaEstado = 'EN_REVISION';
  const writes = repo.writes;
  const reporte = await importarCatalogo(repo.db, [dato], true, true);
  assert.deepEqual(reporte.fichasActualizadas, ['simulacion']);
  assert.deepEqual([repo.writes, row.fichaEstado, row.fichaVersion], [writes, 'EN_REVISION', 1]);
});

test('dry-run lista las fichas nuevas que se agregarían como EN_REVISION', async () => {
  const repo = memoria();
  const dato = entrada('red-nueva');
  await importarCatalogo(repo.db, [dato]);
  const row = [...repo.modelos.values()][0];
  const writes = repo.writes;
  const reporte = await importarCatalogo(repo.db, [{ ...dato, ficha: { id: 'red-nueva' } }], true);
  assert.deepEqual(reporte.fichasAgregadas, ['red-nueva']);
  assert.deepEqual([reporte.completados, reporte.errores.length, repo.writes, row.ficha], [1, 0, writes, undefined]);
  const aplicado = await importarCatalogo(repo.db, [{ ...dato, ficha: { id: 'red-nueva' } }]);
  assert.deepEqual(aplicado.fichasAgregadas, ['red-nueva']);
  assert.deepEqual([repo.modelos.get(row.id).fichaEstado, repo.modelos.get(row.id).fichaVersion], ['EN_REVISION', 1]);
});

test('las 77 fotos WebP pasan validatePhotoData y son menores de 550 KB', async () => {
  const { entradas, errores } = await cargarEntradas();
  assert.deepEqual(errores, []);
  assert.equal(entradas.length, 77);
  for (const fila of entradas) {
    assert.equal(validatePhotoData(fila.imagen), fila.imagen);
    assert.ok(Buffer.from(fila.imagen.split(',')[1], 'base64').length < 550 * 1024);
  }
  const muestra = await prepararFoto(resolve(__dirname, '../../../imagenes', entradas[0].foto.imagen_local));
  assert.equal(validatePhotoData(muestra), muestra);
});

test('ficha inválida informa el campo que falla', () => {
  assert.throws(() => validarFicha({ id: 'x' }), /ficha inválida:.*modelo/);
});
