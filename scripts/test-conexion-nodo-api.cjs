const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { parse } = require('../services/api/node_modules/dotenv');
const { PrismaClient } = require('../packages/db/node_modules/@prisma/client');
const config = parse(fs.readFileSync('packages/db/.env'));
if (!['localhost', '127.0.0.1'].includes(new URL(config.DATABASE_URL).hostname)) throw new Error('Prueba exclusiva de PostgreSQL local');
const base = 'http://localhost:3000/api';
const db = new PrismaClient({ datasources: { db: { url: config.DATABASE_URL } } });
const ids = [randomUUID(), randomUUID()];
const device = suffix => `rf-test-${ids[0]}-${suffix}`;
const report = { checks: [] };
let token;
async function request(route, method = 'GET', body, expected = 200) {
  const response = await fetch(base + route, { method, signal: AbortSignal.timeout(15000), headers: { 'Content-Type': 'application/json', ...(token && { Authorization: `Bearer ${token}` }) }, ...(body && { body: JSON.stringify(body) }) });
  const data = await response.json();
  assert.equal(response.status, expected, `${method} ${route}: ${JSON.stringify(data)}`);
  return data;
}
(async () => {
  try {
    await request('/health');
    token = (await request('/auth/login', 'POST', { email: process.env.E2E_EMAIL || 'admin@compuzells.local', password: process.env.E2E_PASSWORD || 'CambiarMe123!' })).accessToken;
    assert.ok(token);
    await db.$transaction(async tx => {
      for (let i = 0; i < 2; i++) {
        await tx.nodo.create({ data: { id: ids[i], nombreNodo: `RF fixture ${ids[i]}`, latitud: 19, longitud: -99 } });
        await tx.diagramaTopologia.create({ data: { id: ids[i], nodoId: ids[i], nombre: 'RF fixture' } });
        await tx.modeloDispositivoTopologia.create({ data: { id: ids[i], diagramaId: ids[i], nombre: 'Radio fixture', clasificacionId: 'test', tipoId: 'test' } });
        for (const suffix of ['1', '2', 'retired', 'deleted']) {
          await tx.dispositivoTopologia.create({ data: { id: device(`${i}-${suffix}`), diagramaId: ids[i], modeloId: ids[i], posicionX: 0, posicionY: 0, estado: suffix === 'retired' ? 'RETIRADO' : 'OPERATIVO', deleted_at: suffix === 'deleted' ? new Date() : null } });
        }
      }
    });
    // Asegurar que la API usa la misma base local antes de ejercitar escrituras.
    assert.equal((await request(`/nodos/${ids[0]}`)).id, ids[0]);
    const first = { perspectivaNodoId: ids[0], nodoRemotoId: ids[1], instanciaPropiaId: device('0-1'), instanciaRemotaId: device('1-1'), sentido: 'EMITE', tipoMedio: 'RADIOENLACE_RF', frecuenciaGhz: 5.8 };
    const mirror = input => ({ ...input, perspectivaNodoId: input.nodoRemotoId, nodoRemotoId: input.perspectivaNodoId, instanciaPropiaId: input.instanciaRemotaId, instanciaRemotaId: input.instanciaPropiaId, sentido: 'RECIBE' });
    const save = (input, status = 201) => request('/enlaces/conexion-nodo', 'POST', input, status);
    const created = await save(first);
    const mirrored = await save(mirror(first));
    assert.equal(created.id, mirrored.id);
    assert.equal(created.nodoOrigenId, ids[0]);
    assert.equal(created.instanciaEmisoraId, device('0-1'));
    assert.equal(created.frecuenciaGhz, 5.8);
    assert.ok(created.instanciaEmisora.modelo);
    report.checks.push('EMITE y RECIBE -> 201, mismo ID y etiquetas incluidas');
    const concurrent = { ...first, instanciaPropiaId: device('0-2'), instanciaRemotaId: device('1-2') };
    const [left, right] = await Promise.all([save(concurrent), save(mirror(concurrent))]);
    assert.equal(left.id, right.id);
    assert.equal(await db.enlaceInternodo.count({ where: { instanciaEmisoraId: device('0-2'), instanciaReceptoraId: device('1-2'), deleted_at: null } }), 1);
    report.checks.push('Dos POST simultáneos -> mismo ID, una fila viva en PostgreSQL');
    await request(`/enlaces/${created.id}`, 'PATCH', { estadoLegRx: 'CAIDO' });
    const degraded = await save({ ...first, estadoLeg: 'DEGRADADO' });
    assert.equal(degraded.estadoLegTx, 'DEGRADADO');
    assert.equal(degraded.estadoLegRx, 'CAIDO');
    assert.equal(degraded.estadoEnlace, 'CAIDO');
    report.checks.push('Upsert conserva RX y recalcula agregado con CHECK real');
    const edited = await save({ ...first, enlaceId: created.id, instanciaRemotaId: device('1-2') });
    assert.equal(edited.id, created.id);
    assert.equal(edited.instanciaReceptoraId, device('1-2'));
    assert.equal(await db.enlaceInternodo.count({ where: { nodoOrigenId: ids[0] } }), 2);
    await save({ ...concurrent, enlaceId: created.id }, 409);
    await save({ ...first, enlaceId: randomUUID() }, 404);
    report.checks.push('Editar conserva ID; colisión 409 sin fusionar; inexistente 404');
    for (const patch of [
      { instanciaPropiaId: device('0-retired') }, { instanciaPropiaId: device('0-deleted') },
      { instanciaPropiaId: device('1-1') }, { nodoRemotoId: ids[0] },
      { nodoRemotoId: randomUUID() }, { sentido: 'OTRO' }, { instanciaRemotaId: '' },
      { estadoEnlace: 'ACTIVO' },
    ]) await save({ ...first, ...patch }, 400);
    await request('/enlaces', 'POST', { nodoOrigenId: ids[0], nodoDestinoId: ids[1], instanciaEmisoraId: device('0-retired'), tipoMedio: 'RADIOENLACE_RF' }, 400);
    report.checks.push('400: retirado, borrado, ajeno, self, nodo ausente, DTO inválido; CRUD legacy también protegido');
    const fromA = await request(`/enlaces?nodoId=${ids[0]}`);
    const fromB = await request(`/enlaces?nodoId=${ids[1]}`);
    assert.equal(fromA.length, 2);
    assert.deepEqual(fromA.map(x => x.id).sort(), fromB.map(x => x.id).sort());
    await request('/enlaces?nodoId=invalid', 'GET', undefined, 400);
    await request(`/enlaces/${left.id}`, 'DELETE');
    const renewed = await save(concurrent);
    assert.notEqual(renewed.id, left.id);
    report.checks.push('Filtro por ambos extremos y recreación sin resucitar borrados');
    report.verdict = 'PASS';
  } catch (error) {
    report.verdict = 'FAIL';
    report.error = error.message;
    process.exitCode = 1;
  } finally {
    // Borrar exclusivamente fixtures identificados por UUID de esta ejecución.
    try {
      await db.$transaction(async tx => {
        await tx.enlaceInternodo.deleteMany({ where: { OR: [{ nodoOrigenId: { in: ids } }, { nodoDestinoId: { in: ids } }] } });
        await tx.dispositivoTopologia.deleteMany({ where: { diagramaId: { in: ids } } });
        await tx.modeloDispositivoTopologia.deleteMany({ where: { diagramaId: { in: ids } } });
        await tx.nodo.deleteMany({ where: { id: { in: ids } } });
      });
      report.cleaned = true;
    } catch (error) { report.cleaned = false; report.cleanupError = error.message; process.exitCode = 1; }
    await db.$disconnect();
    fs.writeFileSync('repro-conexiones/paso-2-http.json', JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
  }
})();

