const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const path = require('node:path');
const { once } = require('node:events');
const port = 18082;
const base = `http://127.0.0.1:${port}`;
const node = { id: 'guide-fixture', nombreNodo: 'Torre Poniente', latitud: 19, longitud: -99, estadoOperativo: 'OPERATIVO' };
const snapshot = { diagram: { id: 'guide-diagram', name: 'Torre Poniente', operativeStatus: 'operativo' }, buildings: {}, containers: {}, devices: {}, deviceModels: {}, connections: {}, catalogs: { containerTypes: [], classifications: [], deviceTypesByClassification: {}, configFieldKeys: [], cableTypes: [], protocols: [], portTypes: [] } };
snapshot.buildings = { b: { id: 'b', name: 'central', x: 1046, y: 119 } };
snapshot.containers = { c1: { id: 'c1', name: 'Gabinete vacío', typeId: 'ct', x: 475, y: 55, photos: [] }, c2: { id: 'c2', name: 'Gabinete Rack 12U', typeId: 'ct', x: 649, y: 217, photos: [] } };
snapshot.deviceModels = { m1: { id: 'm1', name: 'PowerBeam M2 (PBE-M2-400)', classificationId: 'cls', typeId: 'radio' }, m2: { id: 'm2', name: 'LS108G Switch Gigabit 8 puertos', classificationId: 'cls', typeId: 'switch' } };
snapshot.devices = { d1: { id: 'd1', modelId: 'm1', x: 435, y: 411, status: 'operativo', photos: [], config: [], ports: [] }, d2: { id: 'd2', modelId: 'm2', containerId: 'c2', x: 67, y: 56, status: 'operativo', photos: [], config: [], ports: [] } };
snapshot.connections = { wire: { id: 'wire', name: 'Enlace de prueba', sourceDeviceId: 'd1', targetDeviceId: 'd2', cableTypeId: 'utp' } };
snapshot.catalogs.containerTypes = [{ id: 'ct', label: 'Gabinete', icon: 'server' }];
(async () => {
  const server = spawn(process.execPath, ['serve-static.mjs'], { cwd: path.resolve(__dirname, '../apps/mobile'), env: { ...process.env, PORT: String(port) }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let browser;
  try {
    await once(server.stdout, 'data');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => {
      localStorage.setItem('compuzells-auth', JSON.stringify({ state: { accessToken: 'fixture', refreshToken: 'fixture', user: { id: 'fixture', email: 'fixture@example.test', rol: 'ADMIN' } }, version: 0 }));
    });
    // Toda API usa fixtures; no se envían credenciales ni se mutan datos reales.
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname.startsWith('/api/')) {
        const json = url.pathname === '/api/nodos' ? [node] : url.pathname === '/api/topologia/guide-fixture' ? snapshot : [];
        return route.fulfill({ json });
      }
      if (url.origin === base) return route.continue();
      return route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(10000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    async function openCanvas() {
      await page.getByText('Nodos y Mapa', { exact: true }).first().click();
      await page.getByText('Topología', { exact: true }).click();
      await page.getByText('?', { exact: true }).waitFor();
    }
    await page.goto(base);
    await openCanvas();
    await page.getByText('Crea tu topología', { exact: true }).waitFor();
    await page.getByText('No mostrar más', { exact: true }).click();
    await page.getByText('Crea tu topología', { exact: true }).waitFor({ state: 'hidden' });
    const cdp = await context.newCDPSession(page);
    await cdp.send('Network.setCacheDisabled', { cacheDisabled: true });
    await page.reload({ waitUntil: 'load' });
    await openCanvas();
    assert.equal(await page.getByText('Crea tu topología', { exact: true }).isVisible(), false, 'La guía no reaparece tras recarga sin caché');
    assert.equal(await page.evaluate(() => JSON.parse(localStorage.getItem('compuzells-ui')).state.guideSeen), true);
    // No basta isVisible(): opacity:0 y escalas casi cero pueden existir en el DOM.
    for (const label of ['PowerBeam M2 (PBE-M2-400)', 'LS108G Switch Gigabit 8 puertos', 'Gabinete Rack 12U', 'Gabinete vacío', 'central']) {
      const item = page.getByText(label, { exact: true });
      const box = await item.boundingBox();
      assert.ok(box && box.width > 20 && box.height > 8, label + ': tamaño visual real');
      const opacity = await item.evaluate(el => { let value = 1; for (let n = el; n; n = n.parentElement) value *= Number(getComputedStyle(n).opacity); return value; });
      assert.ok(opacity > 0.99, label + ': opacidad visible');
    }
    const wire = page.locator('path[marker-end]');
    assert.equal(await wire.count(), 1);
    assert.ok(await wire.evaluate(p => p.getTotalLength()) > 200);
    assert.equal(await wire.evaluate(p => getComputedStyle(p).strokeDashoffset), '0px');
    const card = page.getByText('PowerBeam M2 (PBE-M2-400)', { exact: true });
    await card.click();
    await page.getByText('Opción para "PowerBeam M2 (PBE-M2-400)"', { exact: true }).waitFor();
    await page.getByText('Cancelar', { exact: true }).click();
    await page.getByText('LS108G Switch Gigabit 8 puertos', { exact: true }).click();
    await page.getByText('Opción para "LS108G Switch Gigabit 8 puertos"', { exact: true }).waitFor();
    await page.getByText('Cancelar', { exact: true }).click();
    await page.getByText('Gabinete Rack 12U', { exact: true }).click();
    await page.getByText('Opción para "Gabinete Rack 12U"', { exact: true }).waitFor();
    await page.getByText('Cancelar', { exact: true }).click();
    // Mover navega incluso al arrastrar sobre un dispositivo, sin persistir cambios.
    const originalPath = await wire.getAttribute('d');
    let writes = 0;
    page.on('request', request => { if (request.method() === 'PUT') writes++; });
    await page.getByText('Mover', { exact: true }).click();
    const panBefore = await card.boundingBox();
    await page.mouse.move(panBefore.x + 20, panBefore.y + 10);
    await page.mouse.down();
    await page.mouse.move(panBefore.x - 80, panBefore.y - 60, { steps: 12 });
    await page.mouse.up();
    const panAfter = await card.boundingBox();
    assert.ok(panAfter.x < panBefore.x - 50, 'Mover desplaza el lienzo');
    assert.equal(await wire.getAttribute('d'), originalPath, 'Mover conserva las coordenadas de los nodos');
    assert.equal(writes, 0, 'Mover no guarda cambios de topología');
    await page.getByText('Editar', { exact: true }).click();
    const before = await card.boundingBox();
    const previousPath = await wire.getAttribute('d');
    const saved = page.waitForResponse(r => r.request().method() === 'PUT' && r.url().includes('/topologia/'));
    await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
    await page.mouse.down();
    await page.mouse.move(before.x + before.width / 2 + 60, before.y + before.height / 2 + 40, { steps: 12 });
    await page.mouse.up();
    await saved;
    const after = await card.boundingBox();
    assert.ok(Math.abs(after.x - before.x - 60) < 2 && Math.abs(after.y - before.y - 40) < 2, 'El equipo se desplaza visualmente con el arrastre');
    assert.notEqual(await wire.getAttribute('d'), previousPath, 'La conexión sigue al equipo');
    const middle = await wire.evaluate(p => { const q = p.getPointAtLength(p.getTotalLength() / 2); const m = p.getScreenCTM(); return { x: m.a*q.x + m.c*q.y + m.e, y: m.b*q.x + m.d*q.y + m.f }; });
    await page.mouse.click(middle.x, middle.y);
    await page.getByText('Editar conexión', { exact: true }).waitFor({ timeout: 3000 });
    await page.getByText('Cancelar', { exact: true }).click();
    await page.getByText('Etiqueta física', { exact: true }).waitFor({ state: 'hidden' });
    await page.getByText('Lista', { exact: true }).click();
    const catalog = page.getByTestId('canvas-catalog');
    const help = page.getByTestId('canvas-help');
    const helpBounds = await help.boundingBox();
    const catalogBounds = await catalog.boundingBox();
    assert.ok(catalogBounds.y >= helpBounds.y + helpBounds.height - 1, 'Elementos queda debajo de la barra y la ayuda');
    assert.ok(await help.evaluate(el => { const r = el.getBoundingClientRect(); return el.contains(document.elementFromPoint(r.x + 20, r.y + r.height / 2)); }), 'La ayuda no está tapada por el lienzo');
    await catalog.getByText('Conexiones', { exact: true }).click();
    await catalog.getByText('Enlace de prueba', { exact: true }).click();
    await page.getByTestId('connection-locator').waitFor();
    await catalog.waitFor({ state: 'hidden' });
    const highlightPath = page.getByTestId('connection-locator').locator('path').first();
    assert.equal(await highlightPath.getAttribute('d'), await wire.getAttribute('d'), 'Se resalta todo el recorrido de la conexión');
    await page.waitForFunction(() => { const el = document.querySelector('[data-testid="connection-locator"]'); return el && Number(getComputedStyle(el).opacity) < 0.9; });
    await page.getByTestId('connection-locator').waitFor({ state: 'hidden' });
    await page.getByLabel('Acercar lienzo', { exact: true }).click();
    await page.getByLabel('Acercar lienzo', { exact: true }).click();
    await page.getByText('Lista', { exact: true }).click();
    await catalog.getByText('PowerBeam M2 (PBE-M2-400)', { exact: true }).click();
    const ring = page.getByTestId('canvas-focus-ring');
    await ring.waitFor();
    await page.waitForFunction(() => { const a = document.querySelector('[data-testid="canvas-focus-ring"]')?.getBoundingClientRect(); const b = document.querySelector('[data-testid="canvas-viewport"]')?.getBoundingClientRect(); return a && b && a.x >= b.x && a.y >= b.y && a.right <= b.right && a.bottom <= b.bottom; });
    await ring.waitFor({ state: 'hidden' });
    await page.setViewportSize({ width: 390, height: 844 });
    await page.getByText('Lista', { exact: true }).click();
    const smallHelp = await help.boundingBox();
    const smallCatalog = await catalog.boundingBox();
    assert.ok(smallCatalog.y >= smallHelp.y + smallHelp.height - 1, 'En móvil el panel también respeta la ayuda');
    assert.ok(smallCatalog.x >= 0 && smallCatalog.x + smallCatalog.width <= 390, 'El panel cabe en la pantalla');
    assert.ok(smallHelp.height >= 36, 'La ayuda se ajusta a varias líneas');
    await page.screenshot({ path: path.join(require('node:os').tmpdir(), 'topology-mobile-after.png') });
    await page.getByLabel('Cerrar elementos').click();
    await page.setViewportSize({ width: 1440, height: 1000 });
    await page.emulateMedia({ reducedMotion: 'reduce' });
    await page.getByText('Lista', { exact: true }).click();
    await catalog.getByText('Enlace de prueba', { exact: true }).click();
    const reducedLocator = page.getByTestId('connection-locator');
    await reducedLocator.waitFor();
    assert.equal(await reducedLocator.evaluate(el => getComputedStyle(el).opacity), '1', 'Movimiento reducido mantiene un resaltado estático');
    await reducedLocator.waitFor({ state: 'hidden' });
    assert.deepEqual(errors, [], 'Sin errores JavaScript');
    const artifact = process.env.CANVAS_SCREENSHOT || path.join(require('node:os').tmpdir(), 'topology-after.png');
    await page.screenshot({ path: artifact });
    console.log('PASS: navegación sin mutaciones, edición y conexiones; panel y ayuda en escritorio/móvil; localización, zoom y movimiento reducido; recarga sin caché');
    console.log('Captura:', artifact);
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
