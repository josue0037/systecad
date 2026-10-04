const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const { chromium } = require('playwright');
const base = 'http://127.0.0.1:18084';
const category = { id: 'cls', label: 'Red activa', icon: 'network' };
const type = { id: 'type', label: 'Switch', icon: 'router' };
const models = { m: { id: 'm', name: 'Switch compartido', brand: 'Acme', model: 'X1', classificationId: 'cls', typeId: 'type', factorySpecs: { ports: '8 RJ45', voltage: '24V' } } };
const catalog = () => ({ deviceModels: models, classifications: [category], deviceTypesByClassification: { cls: [type] } });
// Pngs opacos visibles (no transparentes): rojo = foto compartida del catálogo,
// azul = foto propia de la instancia. Un fixture transparente "se muestra" pero
// no se ve en las capturas ni permite verificar el pintado real.
const zlib = require('node:zlib');
const crcTable = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
const crc32 = (buf) => { let c = -1; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function solidPng(r, g, b, size = 16) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; for (let x = 0; x < size; x++) { const o = y * (size * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  const chunk = (type, data) => { const t = Buffer.from(type, 'ascii'); const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0); const ctype = Buffer.concat([t, data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(ctype), 0); return Buffer.concat([len, ctype, crc]); };
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
const pngRef = solidPng(230, 30, 30);
const pngInst = solidPng(30, 30, 230);
(async () => {
  const server = spawn(process.execPath, ['serve-static.mjs'], { cwd: path.resolve(__dirname, '../apps/mobile'), env: { ...process.env, PORT: '18084' }, windowsHide: true, stdio: ['ignore','pipe','pipe'] });
  let browser;
  try {
    await once(server.stdout, 'data');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => {
      if (!localStorage.getItem('compuzells-auth')) localStorage.setItem('compuzells-auth', JSON.stringify({ state: { accessToken: 'fixture', refreshToken: 'fixture', user: { id: 'test', email: 'fixture@example.test', rol: 'ADMINISTRADOR' } }, version: 0 }));
      localStorage.setItem('compuzells-ui', JSON.stringify({ state: { guideSeen: true }, version: 0 }));
    });
let topology = null;
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      const method = route.request().method();
      if (url.pathname.startsWith('/api/')) {
        if (url.pathname === '/api/catalogo-general') return route.fulfill({ json: catalog() });
        if (url.pathname.includes('/catalogo-general/categorias/')) {
          const dto = route.request().postDataJSON(); Object.assign(url.pathname.endsWith('/cls') ? category : type, dto);
          return route.fulfill({ json: url.pathname.endsWith('/cls') ? category : type });
        }
        if (url.pathname.includes('/catalogo-general/modelos')) {
          const dto = route.request().postDataJSON();
          assert.deepEqual(Object.keys(dto).sort(), ['name','classificationId','typeId','brand','model','ports','voltage','manualUrl','icon','photo'].sort());
          if (method === 'POST' && Object.values(models).some(m => m.brand.trim().toLowerCase() === dto.brand.trim().toLowerCase() && m.model.trim().toLowerCase() === dto.model.trim().toLowerCase())) return route.fulfill({ status: 409, json: { message: 'Ya existe en el catálogo. Edita la definición existente.' } });
          const id = method === 'POST' ? 'new' : 'm';
          models[id] = { ...dto, id, icon: dto.icon || undefined, factorySpecs: { ports: dto.ports, voltage: dto.voltage } };
          return route.fulfill({ json: models[id] });
        }
        if (url.pathname === '/api/nodos') return route.fulfill({ json: [{ id: 'n1', nombreNodo: 'Nodo prueba', latitud: 0, longitud: 0, estadoOperativo: 'OPERATIVO' }] });
        if (url.pathname === '/api/topologia/n1' && method === 'PUT') { topology = route.request().postDataJSON(); return route.fulfill({ json: topology }); }
        if (url.pathname === '/api/topologia/n1') return route.fulfill({ json: topology ?? { diagram: { id: 'd', name: 'Nodo prueba', operativeStatus: 'operativo' }, buildings: {}, containers: {}, deviceModels: models, devices: { d1: { id: 'd1', modelId: 'm', x: 100, y: 100, status: 'operativo', photos: [], config: [], ports: [] } }, connections: {}, catalogs: { ...catalog(), containerTypes: [], configFieldKeys: [], cableTypes: [], protocols: [], portTypes: [] } } });
        return route.fulfill({ json: [] });
      }
      return url.origin === base ? route.continue() : route.abort();
    });
    const page = await context.newPage(); page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', e => errors.push(e.message));
    await page.goto(base);
    await page.getByLabel('Catálogo general', { exact: true }).click();
    await page.getByTestId('catalog-model-m').waitFor();
    assert.equal(await page.getByTestId('catalog-model-m').count(), 1);
    const oldIcon = await page.getByTestId('catalog-model-m').locator('svg').first().innerHTML();
    await page.getByLabel('Editar tipo Switch', { exact: true }).click();
    await page.getByLabel('Icono server', { exact: true }).click();
    await page.getByText('Guardar', { exact: true }).click();
    await page.getByTestId('catalog-model-m').waitFor();
    assert.equal(type.icon, 'server');
    assert.notEqual(await page.getByTestId('catalog-model-m').locator('svg').first().innerHTML(), oldIcon);
    await page.getByLabel('Editar categoría Red activa', { exact: true }).click();
    await page.getByLabel('Icono energy', { exact: true }).click();
    await page.getByText('Guardar', { exact: true }).click();
    await page.getByTestId('catalog-model-m').waitFor();
    assert.equal(category.icon, 'energy');
    await page.getByTestId('catalog-model-m').click();
    await page.getByLabel('Nombre', { exact: true }).fill('Switch actualizado');
    await page.getByLabel('Voltaje de alimentación', { exact: true }).fill('48V');
    await page.getByLabel('URL del manual', { exact: true }).fill('https://example.test/manual.pdf');
    const fileChooser = page.waitForEvent('filechooser');
    await page.getByText('Subir foto', { exact: true }).click();
    await (await fileChooser).setFiles({ name: 'switch.png', mimeType: 'image/png', buffer: pngRef });
    await page.getByLabel('Vista previa de la foto').waitFor();
    await page.getByText('Guardar', { exact: true }).click();
    await page.getByTestId('catalog-model-m').waitFor();
    assert.ok(models.m.photo.startsWith('data:image/png;base64,'));
    await page.reload();
    await page.getByLabel('Catálogo general', { exact: true }).click();
    await page.getByText('Switch actualizado', { exact: true }).waitFor();
    await page.getByText('48V', { exact: true }).waitFor();
    await page.getByText('Nuevo dispositivo', { exact: true }).click();
    await page.getByLabel('Nombre', { exact: true }).fill('Duplicado');
    await page.getByLabel('Marca', { exact: true }).fill(' acme ');
    await page.getByLabel('Modelo', { exact: true }).fill('x1');
    await page.getByText('Seleccionar categoría', { exact: true }).click();
    await page.getByText('Red activa', { exact: true }).last().click();
    await page.getByText('Seleccionar tipo', { exact: true }).click();
    await page.getByText('Switch', { exact: true }).last().click();
    await page.getByText('Guardar', { exact: true }).click();
    await page.getByText('Ya existe en el catálogo. Edita la definición existente.', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Nombre', { exact: true }).inputValue(), 'Duplicado');
    await page.getByText('Cancelar', { exact: true }).click();
    await page.screenshot({ path: path.join(require('node:os').tmpdir(), 'catalogo-general-desktop.png') });
    await page.getByLabel('Nodos y Mapa', { exact: true }).click();
    await page.getByText('Topología', { exact: true }).click();
await page.getByText('Switch actualizado', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Foto de Switch actualizado').count(), 0, 'El lienzo ya no muestra fotos; solo aparecen en Editar dispositivo');
assert.equal(await page.getByText('Catálogo', { exact: true }).count(), 0, 'No hay editor local del catálogo');
    await page.getByText('Switch actualizado', { exact: true }).click();
    await page.getByText('Editar', { exact: true }).click();
    await page.getByText('Editar dispositivo', { exact: true }).waitFor();
    assert.equal(await page.getByText('Crear nuevo modelo', { exact: true }).count(), 0);
    assert.equal(await page.getByLabel('Marca', { exact: true }).count(), 0);
    assert.equal(await page.getByText('Subir foto', { exact: true }).count(), 0, 'La foto compartida del catálogo solo se edita en Catálogo general');
    assert.equal(await page.getByText('Ir al catálogo', { exact: true }).count(), 1, 'Acceso directo al Catálogo general');
    const instanceChooser = page.waitForEvent('filechooser');
    await page.getByText('Agregar foto', { exact: true }).click();
    await (await instanceChooser).setFiles({ name: 'instancia.png', mimeType: 'image/png', buffer: pngInst });
    await page.getByLabel('Foto de la instancia').waitFor();
    const topologySaved = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().includes('/api/topologia/n1'));
    await page.getByRole('dialog').getByText('Guardar', { exact: true }).click();
    await topologySaved;
    assert.ok(topology.devices.d1.photos[0].uri.startsWith('data:image/png;base64,'), 'La foto de la instancia se persiste en el diagrama');
    await page.reload();
    await page.getByLabel('Nodos y Mapa', { exact: true }).click();
    await page.getByText('Topología', { exact: true }).click();
    await page.getByText('Switch actualizado', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Foto de Switch actualizado').count(), 0, 'El lienzo ya no muestra fotos; solo aparecen en Editar dispositivo');
    const persisted = topology.devices.d1.photos[0].uri;
    assert.ok(persisted.startsWith('data:image/png;base64,'), 'La foto de la instancia se persiste en el diagrama');
    assert.equal(await page.evaluate((uri) => new Promise((res) => { const img = new Image(); img.onload = () => res(img.naturalWidth > 0 && img.naturalHeight > 0); img.onerror = () => res(false); img.src = uri; }), persisted), true, 'La foto de instancia persistida decodifica como imagen');
  await page.screenshot({ path: path.join(require('node:os').tmpdir(), 'catalogo-general-canvas.png') });
    await page.getByText('Switch actualizado', { exact: true }).click();
    await page.getByText('Editar', { exact: true }).click();
    await page.getByText('Editar dispositivo', { exact: true }).waitFor();
    assert.equal(await page.getByLabel('Foto de la instancia').count(), 1, 'La foto de la instancia sigue disponible al reabrir');
    await page.getByText('Ir al catálogo', { exact: true }).click();
    await page.getByTestId('catalog-model-m').waitFor();
    assert.equal(await page.getByLabel('Buscar dispositivos').count(), 1, 'El botón lleva al Catálogo general');
    await page.getByLabel('Catálogo general', { exact: true }).click();
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByTestId('catalog-model-m').waitFor();
    await page.screenshot({ path: path.join(require('node:os').tmpdir(), 'catalogo-general-mobile.png') });
    await page.evaluate(() => { const auth = JSON.parse(localStorage.getItem('compuzells-auth')); auth.state.user.rol = 'TECNICO_CAMPO'; localStorage.setItem('compuzells-auth', JSON.stringify(auth)); });
    await page.reload();
    await page.getByLabel('Catálogo general', { exact: true }).click();
    await page.getByTestId('catalog-model-m').waitFor();
    assert.equal(await page.getByText('Nuevo dispositivo', { exact: true }).count(), 0);
    assert.deepEqual(errors, []);
    console.log('PASS: catálogo global, iconos de categoría/tipo, foto persistida tras recarga, edición compartida, duplicados, fotos de instancia con acceso al catálogo, lectura por técnico, layout móvil y diagrama sin editor de atributos compartidos');
  } finally { await browser?.close(); server.kill(); }
})().catch(e => { console.error(e); process.exitCode = 1; });
