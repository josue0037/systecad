const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { chromium } = require('playwright');
const path = require('node:path');
const { once } = require('node:events');
const port = 18081;
const base = `http://127.0.0.1:${port}`;
const node = { id: 'guide-fixture', nombreNodo: 'Prueba guía', latitud: 19, longitud: -99, estadoOperativo: 'OPERATIVO' };
const snapshot = { diagram: { id: 'guide-diagram', name: 'Prueba guía', operativeStatus: 'operativo' }, buildings: {}, containers: {}, devices: {}, deviceModels: {}, connections: {}, catalogs: { containerTypes: [], classifications: [], deviceTypesByClassification: {}, configFieldKeys: [], cableTypes: [], protocols: [], portTypes: [] } };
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
    await page.getByText('?', { exact: true }).click();
    await page.getByText('Crea tu topología', { exact: true }).waitFor();
    assert.deepEqual(errors, [], 'Sin errores JavaScript');
    console.log('PASS WEB: bienvenida inicial, No mostrar más, recarga sin caché, preferencia persistida y reapertura con ?');
  } finally {
    if (browser) await browser.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
