const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const fs = require('node:fs');
const { parse } = require('../services/api/node_modules/dotenv');
const { PrismaClient } = require('../packages/db/node_modules/@prisma/client');

const config = parse(fs.readFileSync('packages/db/.env'));
const dbUrl = new URL(config.DIRECT_URL || config.DATABASE_URL);
if (!['localhost', '127.0.0.1'].includes(dbUrl.hostname)) throw new Error('Prueba exclusiva de la base local');
const adminPassword = process.env.TEST_CATALOGO_ADMIN_PASSWORD || config.TEST_CATALOGO_ADMIN_PASSWORD;
const expertoPassword = process.env.TEST_CATALOGO_EXPERTO_PASSWORD;
if (!adminPassword || !expertoPassword) throw new Error('Define TEST_CATALOGO_ADMIN_PASSWORD y TEST_CATALOGO_EXPERTO_PASSWORD para la integración local');
const base = process.env.TEST_API_URL || 'http://localhost:3001/api';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('API de prueba debe ser local');

const db = new PrismaClient({ datasources: { db: { url: config.DIRECT_URL || config.DATABASE_URL } } });
const ficha = {
  id: 'prueba-f1', modelo: 'Radio de prueba', marca: 'Prueba', sigla: 'RF', vista: 'radio-cpe', rol: 'radio',
  fidelidad: { fuente: 'Prueba local' }, frente: { pantalla: false, leds: [], botones: [] },
  puertos: [{ id: 'eth0', nombre: 'PoE', tipo: 'poe-in', conector: { familia: 'RJ45' }, poe: 'pasivo-24' }], estados: [],
};
let creado;

async function request(path, method = 'GET', token, body, expected = 200) {
  const response = await fetch(base + path, {
    method,
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await response.json().catch(() => null);
  assert.equal(response.status, expected, `${method} ${path}: ${JSON.stringify(data)}`);
  return data;
}

async function login(email, password) {
  return (await request('/auth/login', 'POST', null, { email, password })).accessToken;
}

(async () => {
  try {
    const admin = await login('admin@compuzells.local', adminPassword);
    const experto = await login('experto@compuzells.local', expertoPassword);
    const tipo = await db.entradaCatalogoGeneral.findFirst({ where: { padreId: { not: null } } });
    assert.ok(tipo?.padreId, 'Se requiere un tipo en el catálogo local');
    const id = randomUUID();
    creado = await db.modeloCatalogoGeneral.create({ data: {
      clave: `test-f1-${id}`, slug: `test-f1-${id}`, nombre: 'Modelo temporal F1',
      clasificacionId: tipo.padreId, tipoId: tipo.id, mvp: true,
    } });
    const path = `/catalogo-general/modelos/${creado.id}/ficha`;
    const fichaModelo = { ...ficha, id: creado.slug };
    const lista = await request('/catalogo-general', 'GET', admin);
    assert.equal(lista.deviceModels[creado.id].mvp, true);
    assert.equal(lista.deviceModels[creado.id].fichaEstado, 'BORRADOR');
    assert.equal((await request(path, 'GET', admin)).ficha, null);
    const invalida = await request(path, 'PUT', admin, { id: 'x' }, 400);
    assert.ok(invalida.errores?.length, 'La respuesta 400 debe listar los errores de Zod');
    await request(path, 'PUT', admin, ficha, 400);
    assert.equal((await request(path, 'PUT', admin, { ...fichaModelo, id: '' })).ficha.id, creado.slug);
    assert.equal((await request(path + '/enviar-revision', 'POST', admin, undefined, 201)).fichaEstado, 'EN_REVISION');
    await request(path + '/validar', 'POST', admin, undefined, 403);
    const validada = await request(path + '/validar', 'POST', experto, undefined, 201);
    assert.equal(validada.fichaEstado, 'VALIDADA');
    assert.equal(validada.ficha.fidelidad.validadoPor, 'experto@compuzells.local');
    const editada = await request(path, 'PUT', admin, fichaModelo);
    assert.equal(editada.fichaEstado, 'BORRADOR');
    assert.equal(editada.validadoPor, null);
    await request(path + '/enviar-revision', 'POST', admin, undefined, 201);
    await request(path + '/rechazar', 'POST', experto, {}, 400);
    assert.equal((await request(path + '/rechazar', 'POST', experto, { motivo: 'Verificar LED' }, 201)).fichaEstado, 'BORRADOR');
    await request(path, 'PUT', experto, fichaModelo);
    await request(path + '/enviar-revision', 'POST', experto, undefined, 201);
    await request(path + '/validar', 'POST', experto, undefined, 409);
    console.log('PASS: catálogo, Zod 400, roles, revisión, firma doble y rechazo');
  } finally {
    if (creado) await db.modeloCatalogoGeneral.delete({ where: { id: creado.id } });
    await db.$disconnect();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
