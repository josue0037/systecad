const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { chromium } = require('playwright');
const path = require('node:path');

const port = 18083;
const base = `http://127.0.0.1:${port}`;
const node = { id: 'recarga-fixture', nombreNodo: 'Recarga aislada', estadoOperativo: 'OPERATIVO' };
function fixture(size) {
  const devices = Object.fromEntries(Array.from({ length: size }, (_, i) => [`d${i}`, {
    id: `d${i}`, modelId: `m${i}`, x: 100 + (i % 4) * 340, y: 100 + Math.floor(i / 4) * 250,
    status: 'operativo', photos: [], config: [], ports: [],
  }]));
  const deviceModels = Object.fromEntries(Array.from({ length: size }, (_, i) => [`m${i}`, {
    id: `m${i}`, name: `Equipo ${i + 1}`, classificationId: 'cls', typeId: 'router',
  }]));
  const count = size === 5 ? 7 : 20;
  const connections = Object.fromEntries(Array.from({ length: count }, (_, i) => [`c${i}`, {
    id: `c${i}`, name: `Cable ${i + 1}`, sourceDeviceId: `d${i % size}`,
    targetDeviceId: `d${(i + 1 + Math.floor(i / size)) % size}`, cableTypeId: 'utp',
  }]));
  return { diagram: { id: 'recarga-diagram', name: 'Recarga aislada', operativeStatus: 'operativo' },
    buildings: {}, containers: {}, devices, deviceModels, connections,
    catalogs: { containerTypes: [], classifications: [], deviceTypesByClassification: {}, configFieldKeys: [],
      cableTypes: [{ id: 'utp', label: 'UTP' }], protocols: [], portTypes: [] } };
}

(async () => {
  const server = spawn(process.execPath, ['serve-static.mjs'], {
    cwd: path.resolve(__dirname, '../apps/mobile'), env: { ...process.env, PORT: String(port) },
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let browser;
  try {
    await once(server.stdout, 'data');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    for (const size of [5, 18]) {
      let state = fixture(size);
      const context = await browser.newContext({ viewport: { width: 1440, height: 850 } });
      await context.addInitScript(() => {
        localStorage.setItem('compuzells-auth', JSON.stringify({ state: { accessToken: 'fixture', refreshToken: 'fixture',
          user: { id: 'fixture', email: 'fixture@example.test', rol: 'ADMIN' } }, version: 0 }));
        localStorage.setItem('compuzells-ui', JSON.stringify({ state: { guideSeen: true }, version: 0 }));
      });
      await context.route('**/*', async route => {
        const url = new URL(route.request().url());
        if (url.pathname.startsWith('/api/')) {
          if (url.pathname === '/api/nodos') return route.fulfill({ json: [node] });
          if (url.pathname === '/api/topologia/recarga-fixture') {
            if (route.request().method() === 'PUT') {
              const payload = route.request().postDataJSON();
              state = { ...state, ...payload, deviceModels: state.deviceModels };
              return route.fulfill({ json: { validaciones: {} } });
            }
            return route.fulfill({ json: state });
          }
          if (url.pathname.startsWith('/api/catalogo-general/fichas')) return route.fulfill({ json: {} });
          return route.fulfill({ json: [] });
        }
        if (url.origin === base) return route.continue();
        return route.abort();
      });
      const page = await context.newPage();
      const open = async () => {
        await page.getByText('Nodos y Mapa', { exact: true }).first().click();
        await page.getByText('Topología', { exact: true }).click();
        await page.getByLabel('Ajustar toda la topología').waitFor();
      };
      const counts = async () => {
        await page.getByText('Lista', { exact: true }).click();
        const text = await page.getByTestId('canvas-catalog').innerText();
        await page.getByLabel('Cerrar elementos').click();
        return { devices: Number(text.match(/DISPOSITIVOS · (\d+)/)?.[1]), cables: Number(text.match(/CONEXIONES · (\d+)/)?.[1]) };
      };
      await page.goto(base);
      await open();
      assert.deepEqual(await counts(), { devices: size, cables: size === 5 ? 7 : 20 });
      const card = page.getByText('Equipo 1', { exact: true }).first();
      const before = await card.boundingBox();
      await page.mouse.move(before.x + before.width / 2, before.y + before.height / 2);
      await page.mouse.down();
      await page.mouse.move(before.x + before.width / 2 + 40, before.y + before.height / 2 + 20, { steps: 8 });
      await page.mouse.up();
      await page.getByLabel('Deshacer (Ctrl+Z)').click();
      await page.getByLabel('Rehacer (Ctrl+Y)').click();
      await page.waitForTimeout(900);
      await page.reload();
      await open();
      assert.deepEqual(await counts(), { devices: size, cables: size === 5 ? 7 : 20 });
      if (size === 5) for (const width of [390, 531]) {
        await page.setViewportSize({ width, height: 844 });
        const fit = page.getByLabel('Ajustar toda la topología');
        await fit.click();
        assert.equal(await fit.isVisible(), true);
        await fit.evaluate(el => {
          let parent = el.parentElement;
          while (parent && parent !== document.body) {
            if (parent.scrollWidth > parent.clientWidth) { parent.scrollLeft = 0; break; }
            parent = parent.parentElement;
          }
        });
        await page.screenshot({ path: path.resolve(__dirname, `../docs/auditoria/visualizador-2026-10-08/lienzo-${width}.png`) });
      }
      if (size === 5) {
        await page.setViewportSize({ width: 390, height: 844 });
        await page.getByText('Nodos', { exact: true }).first().click();
        const nodeCard = page.getByText('Recarga aislada', { exact: true }).first().locator('..');
        for (const label of ['Topología', 'Editar', 'Eliminar']) {
          const action = nodeCard.getByText(label, { exact: true });
          await action.waitFor();
          const box = await action.boundingBox();
          assert.ok(box && box.x >= 0 && box.x + box.width <= 390, `${label} visible en 390 px`);
        }
        await page.screenshot({ path: path.resolve(__dirname, '../docs/auditoria/visualizador-2026-10-08/nodos-390.png') });
      }
      await context.close();
      console.log(`PASS: ${size} equipos, ${size === 5 ? 7 : 20} cables tras deshacer, rehacer y recargar`);
    }
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch(error => { console.error(error); process.exitCode = 1; });
