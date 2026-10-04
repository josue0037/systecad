const assert = require('node:assert/strict');
const fs = require('node:fs');
const { randomUUID } = require('node:crypto');
const { parse } = require('../services/api/node_modules/dotenv');
const { PrismaClient } = require('../packages/db/node_modules/@prisma/client');
const { CatalogoGeneralService } = require('../services/api/dist/topologia/catalogo-general.service');
const { TopologiaService } = require('../services/api/dist/topologia/topologia.service');
const config = parse(fs.readFileSync('packages/db/.env'));
if (!['localhost','127.0.0.1'].includes(new URL(config.DATABASE_URL).hostname)) throw new Error('Prueba exclusiva de PostgreSQL local');
const db = new PrismaClient({ datasources: { db: { url: config.DATABASE_URL } } });
const rollback = new Error('ROLLBACK_FIXTURES');
(async () => {
  try {
    await db.$transaction(async tx => {
      const scoped = new Proxy(tx, { get(target, key) { return key === '$transaction' ? fn => fn(tx) : target[key]; } });
      const catalog = new CatalogoGeneralService(scoped);
      const topology = new TopologiaService(scoped, catalog);
      const suffix = randomUUID();
      const category = await catalog.guardarEntrada({ label: 'Fixture ' + suffix, icon: 'network' });
      const type = await catalog.guardarEntrada({ label: 'Switch', parentId: category.id, icon: 'router' });
      const input = { name: 'Switch fixture', brand: suffix, model: 'X1', classificationId: category.id, typeId: type.id, ports: '8 RJ45', voltage: '24V', manualUrl: 'https://example.test/manual.pdf' };
      const model = await catalog.guardarModelo(input);
      const ids = [randomUUID(), randomUUID()];
      for (const id of ids) {
        await tx.nodo.create({ data: { id, nombreNodo: 'Fixture', latitud: 0, longitud: 0 } });
        const initial = await topology.obtener(id);
        await topology.guardar(id, { ...initial, devices: { device: { id: 'device', modelId: model.id, serialNumber: id, x: 10, y: 20, status: 'operativo', photos: [], config: [], ports: [] } } });
      }
      assert.equal(await tx.modeloCatalogoGeneral.count({ where: { marca: suffix } }), 1);
      const old = await topology.obtener(ids[0]);
      const photo = 'data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+aF9sAAAAASUVORK5CYII=';
      await catalog.guardarModelo({ ...input, name: 'Nombre compartido actualizado', photo, icon: 'radio', voltage: '48V' }, model.id);
      await catalog.guardarEntrada({ label: 'Switch', parentId: category.id, icon: 'server' }, type.id);
      // Un snapshot viejo no puede restaurar definiciones compartidas obsoletas.
      old.deviceModels[model.id].name = 'Intento desde el lienzo';
      old.catalogs.deviceTypesByClassification[category.id][0].icon = 'battery';
      old.devices.device.x = 80;
      await topology.guardar(ids[0], old);
      for (const id of ids) {
        const snapshot = await topology.obtener(id);
        assert.equal(snapshot.deviceModels[model.id].name, 'Nombre compartido actualizado');
        assert.equal(snapshot.deviceModels[model.id].photo, photo);
        assert.equal(snapshot.deviceModels[model.id].factorySpecs.voltage, '48V');
        assert.equal(snapshot.catalogs.deviceTypesByClassification[category.id][0].icon, 'server');
        assert.equal(snapshot.devices.device.modelId, model.id);
        assert.equal(snapshot.devices.device.serialNumber, id);
      }
      assert.equal((await topology.obtener(ids[0])).devices.device.x, 80);
      const invalid = await topology.obtener(ids[0]);
      invalid.devices.device.modelId = 'modelo-inventado';
      await assert.rejects(topology.guardar(ids[0], invalid), /Modelo de dispositivo inválido/);
      // Verifica el índice único usando un savepoint: el conflicto no aborta la prueba completa.
      await tx.$executeRawUnsafe('SAVEPOINT duplicate_model');
      await assert.rejects(catalog.guardarModelo({ ...input, brand: suffix.toUpperCase(), model: ' x1 ', name: 'Otro nombre' }), /Ya existe/);
      await tx.$executeRawUnsafe('ROLLBACK TO SAVEPOINT duplicate_model');
      console.log('PASS: un modelo en dos diagramas, foto persistente, cambios globales, datos de instancia intactos, snapshot obsoleto sin sobreescritura, referencias y duplicados protegidos');
      throw rollback;
    }, { timeout: 30000 });
  } catch (error) { if (error !== rollback) throw error; }
  finally { await db.$disconnect(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
