const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const zlib = require('node:zlib');
const { chromium } = require('playwright');
const port = 18083;
const base = `http://127.0.0.1:${port}`;
const node = { id: 'n-photo', nombreNodo: 'Nodo Foto', latitud: 19, longitud: -99, estadoOperativo: 'OPERATIVO' };
let snapshot = {
  diagram: { id: 'd-photo', name: 'Nodo Foto', operativeStatus: 'operativo' },
  buildings: { b: { id: 'b', name: 'Edificio Norte', x: 200, y: 120 } },
  containers: { c: { id: 'c', name: 'Gabinete Torre', typeId: 'ct', x: 500, y: 200, photos: [] } },
  devices: {}, deviceModels: {}, connections: {},
  catalogs: { containerTypes: [{ id: 'ct', label: 'Gabinete', icon: 'server' }], classifications: [], deviceTypesByClassification: {}, configFieldKeys: [], cableTypes: [], protocols: [], portTypes: [] },
};
const crcTable = (() => { const t = new Int32Array(256); for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c; } return t; })();
const crc32 = (buf) => { let c = -1; for (const b of buf) c = crcTable[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ -1) >>> 0; };
function solidPng(r, g, b, size = 16) {
  const raw = Buffer.alloc(size * (size * 3 + 1));
  for (let y = 0; y < size; y++) { raw[y * (size * 3 + 1)] = 0; for (let x = 0; x < size; x++) { const o = y * (size * 3 + 1) + 1 + x * 3; raw[o] = r; raw[o + 1] = g; raw[o + 2] = b; } }
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  const chunk = (type, data) => { const t = Buffer.from(type, 'ascii'); const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0); const ctype = Buffer.concat([t, data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(ctype), 0); return Buffer.concat([len, ctype, crc]); };
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
}
function fotoGrande() {
  const size = 480;
  const raw = Buffer.alloc(size * (size * 3 + 1));
  require('node:crypto').randomFillSync(raw);
  for (let y = 0; y < size; y++) raw[y * (size * 3 + 1)] = 0;
  const ihdr = Buffer.alloc(13); ihdr.writeUInt32BE(size, 0); ihdr.writeUInt32BE(size, 4); ihdr[8] = 8; ihdr[9] = 2;
  const chunk = (type, data) => { const t = Buffer.from(type, 'ascii'); const len = Buffer.alloc(4); len.writeUInt32BE(data.length, 0); const ctype = Buffer.concat([t, data]); const crc = Buffer.alloc(4); crc.writeUInt32BE(crc32(ctype), 0); return Buffer.concat([len, ctype, crc]); };
  const png = Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', zlib.deflateSync(raw)), chunk('IEND', Buffer.alloc(0))]);
  const b64 = png.toString('base64');
  assert.ok(b64.length > 750000, 'El fixture debe superar el límite de 550 KB para probar la compresión (era ' + b64.length + ')');
  return png;
}
(async () => {
  const server = spawn(process.execPath, ['serve-static.mjs'], { cwd: path.resolve(__dirname, '../apps/mobile'), env: { ...process.env, PORT: String(port) }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let browser;
  let sent = null;
  try {
    await once(server.stdout, 'data');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => {
      localStorage.setItem('compuzells-auth', JSON.stringify({ state: { accessToken: 'fixture', refreshToken: 'fixture', user: { id: 'fixture', email: 'fixture@example.test', rol: 'ADMIN' } }, version: 0 }));
      localStorage.setItem('compuzells-ui', JSON.stringify({ state: { guideSeen: true }, version: 0 }));
    });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      const method = route.request().method();
      if (url.pathname.startsWith('/api/')) {
        if (url.pathname === '/api/nodos') return route.fulfill({ json: [node] });
        if (url.pathname === '/api/topologia/n-photo' && method === 'PUT') { sent = route.request().postDataJSON(); snapshot = { ...sent }; return route.fulfill({ json: sent }); }
        if (url.pathname === '/api/topologia/n-photo') return route.fulfill({ json: snapshot });
        return route.fulfill({ json: [] });
      }
      return url.origin === base ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    const abrirFormulario = async (nombre, titulo, menuTitulo) => {
      await page.getByText(nombre, { exact: true }).click();
      await page.getByText(menuTitulo, { exact: true }).waitFor();
      await page.getByText('Editar', { exact: true }).click();
      await page.getByText(titulo, { exact: true }).waitFor();
      return page.getByRole('dialog');
    };
    const thumbDataUri = (dialog) => dialog.evaluate(dlg => {
      for (const el of dlg.querySelectorAll('div')) {
        const bg = getComputedStyle(el).backgroundImage;
        if (bg && bg.includes('base64,')) return bg;
      }
      return null;
    });
    const subir = async (dialog, buffer) => {
      const chooser = page.waitForEvent('filechooser');
      await dialog.getByLabel('Agregar foto').click();
      await (await chooser).setFiles({ name: 'foto.png', mimeType: 'image/png', buffer });
      const put = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().includes('/topologia/'));
      const bg = await thumbDataUri(dialog);
      assert.ok(bg && bg.includes('base64,'), 'La miniatura subida se pinta con data-URI (no blob)');
      await dialog.getByText('Guardar', { exact: true }).click();
      await put;
    };
    const abrirCanvas = async () => {
      await page.getByText('Nodos y Mapa', { exact: true }).first().click();
      await page.getByText('Topología', { exact: true }).click();
    };
    await page.goto(base);
    await abrirCanvas();
    await page.getByText('Gabinete Torre', { exact: true }).waitFor();

    let dialog = await abrirFormulario('Gabinete Torre', 'Editar contenedor', 'Opción para "Gabinete Torre"');
    await subir(dialog, solidPng(30, 30, 230));
    assert.ok(sent.containers.c.photos[0].uri.startsWith('data:image/png;base64,'), 'La foto del contenedor persiste como data-URI');

    await page.reload();
    await abrirCanvas();
    await page.getByText('Gabinete Torre', { exact: true }).waitFor();
    dialog = await abrirFormulario('Gabinete Torre', 'Editar contenedor', 'Opción para "Gabinete Torre"');
    assert.ok((await thumbDataUri(dialog) ?? '').includes('base64,'), 'La foto del contenedor sobrevive a la recarga');
    await dialog.getByText('Cancelar', { exact: true }).click();

    dialog = await abrirFormulario('Edificio Norte', 'Editar edificio', 'Editar "Edificio Norte"');
    await subir(dialog, fotoGrande());
    assert.ok(sent.buildings.b.photo.startsWith('data:image/jpeg;base64,'), 'Una foto grande se comprime a JPEG y persiste: ' + sent.buildings.b.photo.slice(0, 40));

    await page.reload();
    await abrirCanvas();
    await page.getByText('Edificio Norte', { exact: true }).waitFor();
    dialog = await abrirFormulario('Edificio Norte', 'Editar edificio', 'Editar "Edificio Norte"');
    assert.ok((await thumbDataUri(dialog) ?? '').includes('base64,'), 'La foto del edificio sobrevive a la recarga');

    assert.deepEqual(errors, [], 'Sin errores JavaScript');
    console.log('PASS: fotos de contenedor y edificio se suben como data-URI, se guardan en el PUT y sobreviven a la recarga (no son URLs blob)');
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });