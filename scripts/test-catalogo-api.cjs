const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { parse } = require('../services/api/node_modules/dotenv');
const fs = require('node:fs');
const { PrismaClient } = require('../packages/db/node_modules/@prisma/client');
const config = parse(fs.readFileSync('packages/db/.env'));
if (new URL(config.DATABASE_URL).hostname !== 'localhost') throw new Error('Prueba exclusiva de la base local');
const db = new PrismaClient({ datasources: { db: { url: config.DATABASE_URL } } });
const base = process.env.TEST_API_URL || 'http://localhost:3001/api';
if (!['localhost', '127.0.0.1'].includes(new URL(base).hostname)) throw new Error('API de prueba debe ser local');
let token;
const creados = {};
async function req(path, method = 'GET', body, status = 200) {
  const r = await fetch(base + path, { method, headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) }, body: body ? JSON.stringify(body) : undefined });
  const data = await r.json();
  assert.equal(r.status, status, `${method} ${path}: ${JSON.stringify(data)}`);
  return data;
}
(async () => {
  try {
    await req('/administracion/tipos', 'GET', undefined, 401);
    token = (await req('/auth/login', 'POST', { email: 'admin@compuzells.local', password: 'CambiarMe123!' }, 200)).accessToken;
    const clave = 'TEST_' + randomUUID().replaceAll('-', '').toUpperCase();
    const capa = await req('/administracion/clasificaciones', 'POST', { nombre: 'Prueba temporal', clave }, 201); creados.capa = capa.id;
    const tipo = await req('/administracion/tipos', 'POST', { nombre: 'Sensor temporal', clave, clasificacionId: capa.id }, 201); creados.tipo = tipo.id;
    const campo = await req('/administracion/campos', 'POST', { nombre: 'IP gestión', clave: 'gestion', tipoDato: 'IP', esRequerido: true, tipoDispositivoId: tipo.id }, 201); creados.campo = campo.id;
    const icono = await req('/administracion/iconos', 'POST', { nombre: 'Temporal', valor: `https://example.com/${clave}.svg` }, 201); creados.icono = icono.id;
    await req(`/administracion/iconos/${icono.id}`, 'PATCH', { nombre: 'Temporal editado' });
    const modelo = { nombreModelo: 'Plantilla de prueba', clasificacion: clave, tipoDispositivo: clave, icono: 'radio' };
    await req('/catalogo', 'POST', modelo, 400);
    await req('/catalogo', 'POST', { ...modelo, caracteristicas: { gestion: '999.0.0.1' } }, 400);
    const plantilla = await req('/catalogo', 'POST', { ...modelo, caracteristicas: { gestion: '192.0.2.10' } }, 201); creados.catalogo = plantilla.id;
    await req(`/catalogo/${plantilla.id}`, 'PATCH', { descripcion: 'Actualización parcial preserva campos' });
    await req(`/administracion/tipos/${tipo.id}`, 'DELETE', undefined, 409);
    const nodo = await req('/nodos', 'POST', { nombreNodo: clave, latitud: 19, longitud: -99 }, 201); creados.nodo = nodo.id;
    const equipo = await req('/instancias', 'POST', { nodoId: nodo.id, catalogoId: plantilla.id, posicionX: 10, posicionY: 20 }, 201); creados.instancia = equipo.id;
    await req('/instancias/posiciones', 'PATCH', { posiciones: [{ id: equipo.id, posicionX: 30, posicionY: 40 }] });
    await req('/instancias/posiciones', 'PATCH', { posiciones: [{ id: equipo.id, posicionX: 90, posicionY: 90 }, { id: randomUUID(), posicionX: 1, posicionY: 1 }] }, 404);
    assert.equal((await req(`/instancias/${equipo.id}`)).posicionX, 30, 'El fallo revierte todo el lote');
    console.log('PASS: JWT, CRUD dinámico, IP requerida, edición parcial, FK protegida y rollback atómico real');
  } finally {
    // Solo IDs creados por esta ejecución; no elimina registros del usuario.
    if (creados.instancia) await db.instanciaDispositivo.delete({ where: { id: creados.instancia } });
    if (creados.nodo) await db.nodo.delete({ where: { id: creados.nodo } });
    if (creados.catalogo) await db.catalogoDispositivo.delete({ where: { id: creados.catalogo } });
    if (creados.campo) await db.campoPersonalizado.delete({ where: { id: creados.campo } });
    if (creados.tipo) await db.tipoDispositivo.delete({ where: { id: creados.tipo } });
    if (creados.capa) await db.clasificacion.delete({ where: { id: creados.capa } });
    if (creados.icono) await db.icono.delete({ where: { id: creados.icono } });
    await db.$disconnect();
  }
})().catch(error => { console.error(error.message); process.exitCode = 1; });
