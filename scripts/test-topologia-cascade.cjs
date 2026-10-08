// HTTP Nest + Prisma real, con esquema PostgreSQL local desechable.
// Ejecutar desde la raíz: node scripts/test-topologia-cascade.cjs
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { spawnSync } = require('node:child_process');
const { randomUUID } = require('node:crypto');
const ts = require('../node_modules/typescript');
const { parse } = require('../services/api/node_modules/dotenv');
const { PrismaClient } = require('../packages/db/node_modules/@prisma/client');
require('../services/api/node_modules/reflect-metadata');
require.extensions['.ts'] = (module, filename) => module._compile(ts.transpileModule(fs.readFileSync(filename, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS, target: ts.ScriptTarget.ES2022, experimentalDecorators: true, emitDecoratorMetadata: true, esModuleInterop: true } }).outputText, filename);
const { Test } = require('../services/api/node_modules/@nestjs/testing');
const { ValidationPipe } = require('../services/api/node_modules/@nestjs/common');
const request = require('../services/api/node_modules/supertest');
const { TopologiaController } = require('../services/api/src/topologia/topologia.controller.ts');
const { TopologiaService } = require('../services/api/src/topologia/topologia.service.ts');
const { CatalogoGeneralService } = require('../services/api/src/topologia/catalogo-general.service.ts');
const { PrismaService } = require('../services/api/src/prisma/prisma.service.ts');
const { useDataStore } = require('../apps/mobile/src/topology-app/store/dataStore.ts');
const root = path.resolve(__dirname, '..');
const config = parse(fs.readFileSync(path.join(root, 'packages/db/.env')));
const url = new URL(config.DIRECT_URL || config.DATABASE_URL);
assert.ok(['localhost', '127.0.0.1'].includes(url.hostname), 'Solo PostgreSQL local');
const schema = 'codex_cascade_' + randomUUID().replaceAll('-', '');
url.searchParams.set('schema', schema);
const db = new PrismaClient({ datasources: { db: { url: url.toString() } } });
const empty = removed => ({ diagram: {}, buildings: {}, containers: {}, deviceModels: {}, devices: {}, connections: {}, catalogs: {}, removed });
const kinds = { buildings: 'edificioTopologia', containers: 'contenedorTopologia', devices: 'dispositivoTopologia', connections: 'conexionTopologia' };
let app;
let http;
async function put(nodoId, payload) {
  const res = await http.put(`/api/topologia/${nodoId}`).send(payload);
  assert.equal(res.status, 200, JSON.stringify(res.body));
  return res.body;
}
async function fixture() {
  const nodo = await db.nodo.create({ data: { nombreNodo: 'Cascade test', latitud: 19, longitud: -99 } });
  const model = { id: 'm', name: 'Radio', classificationId: 'cls_radiorf', typeId: 'typ_antena' };
  const device = (id, parent = {}) => ({ id, modelId: 'm', status: 'operativo', x: 1, y: 2, ...parent });
  const data = {
    diagram: { name: 'Fixture' },
    buildings: { b: { id: 'b', name: 'Edificio', x: 0, y: 0 }, other: { id: 'other', name: 'Otro', x: 100, y: 100 } },
    containers: { c: { id: 'c', name: 'Gabinete', typeId: 'ct_gabinete', buildingId: 'b', x: 0, y: 0 }, sibling: { id: 'sibling', name: 'Otro', typeId: 'ct_gabinete', buildingId: 'other', x: 0, y: 0 } },
    deviceModels: { m: model },
    devices: { nested: device('nested', { containerId: 'c' }), direct: device('direct', { buildingId: 'b' }), loose: device('loose'), sibling: device('sibling', { containerId: 'sibling' }) },
    connections: { link: { id: 'link', sourceDeviceId: 'nested', targetDeviceId: 'direct', cableTypeId: 'cable_utp' } },
    catalogs: {},
  };
  await put(nodo.id, data);
  return { node: nodo.id, diagram: `diag_${nodo.id}`, data };
}
async function row(f, kind, id) {
  return db[kinds[kind]].findUniqueOrThrow({ where: { id: `${f.diagram}:${id}` } });
}
async function state(f, kind, id, deleted) {
  const r = await row(f, kind, id);
  assert.equal(r.deleted_at !== null, deleted, `${kind}/${id} deleted=${deleted}`);
}
async function untouched(f) {
  await state(f, 'buildings', 'other', false);
  await state(f, 'containers', 'sibling', false);
  await state(f, 'devices', 'sibling', false);
  await state(f, 'devices', 'loose', false);
}
function clientPayload(f, kind, mode) {
  useDataStore.setState(structuredClone(f.data));
  const action = kind === 'buildings' ? 'deleteBuilding' : 'deleteContainer';
  useDataStore.getState()[action](kind === 'buildings' ? 'b' : 'c', mode);
  const s = useDataStore.getState();
  const result = { diagram: s.diagram, catalogs: {} };
  const removed = {};
  for (const key of ['buildings', 'containers', 'deviceModels', 'devices', 'connections']) {
    result[key] = s[key];
    removed[key] = Object.keys(f.data[key]).filter(id => !s[key][id]);
  }
  return { ...result, removed };
}
(async () => {
  try {
    const push = spawnSync(process.execPath, [require.resolve('../packages/db/node_modules/prisma/build/index.js'), 'db', 'push', '--schema', 'packages/db/prisma/schema.prisma', '--skip-generate'], { cwd: root, encoding: 'utf8', env: { ...process.env, DATABASE_URL: url.toString(), DIRECT_URL: url.toString() } });
    assert.equal(push.status, 0, push.stderr);
    await db.entradaCatalogoGeneral.create({ data: { id: 'cls_radiorf', clave: 'cls_radiorf', nombre: 'Radio RF' } });
    await db.entradaCatalogoGeneral.create({ data: { id: 'typ_antena', clave: 'typ_antena', nombre: 'Antena', padreId: 'cls_radiorf' } });
    await db.modeloCatalogoGeneral.create({ data: { id: 'm', clave: 'm', nombre: 'Radio', clasificacionId: 'cls_radiorf', tipoId: 'typ_antena' } });
    const module = await Test.createTestingModule({ controllers: [TopologiaController], providers: [TopologiaService,
      { provide: PrismaService, useValue: db },
      { provide: CatalogoGeneralService, useValue: { obtener: async () => ({ deviceModels: [{ id: 'm', name: 'Radio', classificationId: 'cls_radiorf', typeId: 'typ_antena' }], classifications: [], deviceTypesByClassification: {} }) } },
    ] }).compile();
    // Se prueba HTTP/DTO/servicio/DB; autenticación global queda fuera de esta regresión.
    app = module.createNestApplication();
    app.setGlobalPrefix('api');
    app.useGlobalPipes(new ValidationPipe({ whitelist: true, forbidNonWhitelisted: true, transform: true }));
    await app.init();
    http = request(app.getHttpServer());
    const keeper = await fixture();
    const failures = [];
    async function scenario(name, run) {
      try { await run(); console.log('PASS:', name); } catch (error) { failures.push(name); console.error('FAIL:', name, error.message); }
    }
    await scenario('crear, borrar, deshacer y recargar equipo y cable', async () => {
      const f = await fixture();
      const removed = structuredClone(f.data);
      delete removed.devices.nested;
      delete removed.connections.link;
      removed.removed = { devices: ['nested'], connections: ['link'] };
      await put(f.node, removed);
      await state(f, 'devices', 'nested', true);
      await state(f, 'connections', 'link', true);
      const restored = await put(f.node, f.data);
      await state(f, 'devices', 'nested', false);
      await state(f, 'connections', 'link', false);
      const reloaded = await http.get(`/api/topologia/${f.node}`);
      assert.equal(reloaded.status, 200);
      assert.equal(Object.keys(reloaded.body.devices).length, Object.keys(restored.devices).length);
      assert.equal(Object.keys(reloaded.body.connections).length, Object.keys(restored.connections).length);
      assert.ok(reloaded.body.devices.nested && reloaded.body.connections.link);
      await put(f.node, { ...removed, removed: { devices: ['nested'] } });
      await state(f, 'connections', 'link', true);
      const withoutOrphan = await http.get(`/api/topologia/${f.node}`);
      assert.equal(withoutOrphan.body.connections.link, undefined);
    });
    await scenario('solo removed.buildings borra contenedor, dispositivo directo y anidado; idempotente', async () => {
      const f = await fixture();
      const payload = empty({ buildings: ['b'] });
      const response = await put(f.node, payload);
      await state(f, 'buildings', 'b', true);
      await state(f, 'containers', 'c', true);
      await state(f, 'devices', 'direct', true);
      await state(f, 'devices', 'nested', true);
      assert.equal(response.containers.c, undefined);
      assert.equal(response.devices.direct, undefined);
      assert.equal(response.devices.nested, undefined);
      await untouched(f);
      const stamp = (await row(f, 'devices', 'nested')).deleted_at.getTime();
      await put(f.node, payload);
      assert.equal((await row(f, 'devices', 'nested')).deleted_at.getTime(), stamp);
    });
    await scenario('solo removed.containers borra dispositivos y preserva edificio y hermanos', async () => {
      const f = await fixture();
      await put(f.node, empty({ containers: ['c'] }));
      await state(f, 'containers', 'c', true);
      await state(f, 'devices', 'nested', true);
      await state(f, 'devices', 'direct', false);
      await state(f, 'buildings', 'b', false);
      await untouched(f);
    });
    for (const kind of ['buildings', 'containers']) for (const mode of ['all', 'release']) {
      await scenario(`payload del store real: ${kind}/${mode}, con repetición`, async () => {
        const f = await fixture();
        const payload = clientPayload(f, kind, mode);
        await put(f.node, payload);
        await put(f.node, payload);
        await state(f, kind, kind === 'buildings' ? 'b' : 'c', true);
        await state(f, 'devices', 'nested', mode === 'all');
        await state(f, 'devices', 'direct', mode === 'all' && kind === 'buildings');
        await state(f, 'connections', 'link', mode === 'all');
        if (kind === 'buildings') await state(f, 'containers', 'c', mode === 'all');
        if (mode === 'release') {
          if (kind === 'buildings') {
            assert.equal((await row(f, 'containers', 'c')).edificioId, null);
            assert.equal((await row(f, 'devices', 'direct')).edificioId, null);
          } else assert.equal((await row(f, 'devices', 'nested')).contenedorId, null);
        }
        await untouched(f);
      });
    }
    await scenario('sin removed y con IDs inexistentes no borra datos', async () => {
      const f = await fixture();
      await put(f.node, f.data);
      await put(f.node, empty({ buildings: ['missing'], containers: ['missing'] }));
      await state(f, 'buildings', 'b', false);
      await state(f, 'containers', 'c', false);
      await state(f, 'devices', 'nested', false);
    });
    await state(keeper, 'buildings', 'b', false);
    await state(keeper, 'containers', 'c', false);
    await state(keeper, 'devices', 'nested', false);
    console.log('PASS: aislamiento entre diagramas con IDs de cliente iguales');
    assert.deepEqual(failures, [], 'Todos los escenarios deben pasar');
  } finally {
    if (app) await app.close();
    // Solo el esquema aleatorio creado por esta ejecución; nunca public.
    assert.match(schema, /^codex_cascade_[a-f0-9]{32}$/);
    await db.$executeRawUnsafe(`DROP SCHEMA IF EXISTS "${schema}" CASCADE`);
    await db.$disconnect();
    console.log('CLEANUP: esquema de prueba eliminado');
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
