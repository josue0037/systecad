const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const base = process.env.MAP_TEST_URL || 'http://localhost:8081';
const output = path.resolve(__dirname, '../repro-conexiones');
(async () => {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const report = { errors: [], failedRequests: [], httpErrors: [] };
  try {
    const worker = await context.request.get(`${base}/maplibre-gl-worker.mjs`);
    assert.equal(worker.status(), 200, 'El worker local debe servirse después del export');
    assert.match(worker.headers()['content-type'], /javascript/);
    assert.equal((await context.request.get(`${base}/maplibre-gl-shared.mjs`)).status(), 200, 'Dependencia ESM del worker');
    const css = await context.request.get(`${base}/maplibre-gl.css`);
    assert.equal(css.status(), 200, 'CSS local de la misma versión');
    await context.addInitScript(() => {
      window.__mapSources = {};
      const post = Worker.prototype.postMessage;
      Worker.prototype.postMessage = function (message, ...rest) {
        if (message?.data?.source === 'enlaces' && message.data.data?.features) {
          window.__mapSources.enlaces = JSON.parse(JSON.stringify(message.data.data));
        }
        return post.call(this, message, ...rest);
      };
    });
    const page = await context.newPage();
    page.setDefaultTimeout(20000);
    page.on('pageerror', error => report.errors.push(error.message));
    page.on('console', message => { if (message.type() === 'error') report.errors.push(message.text()); });
    page.on('requestfailed', request => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
    page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ url: response.url(), status: response.status() }); });
    await page.goto(base);
    await page.locator('input').nth(0).fill(process.env.E2E_EMAIL || 'admin@compuzells.local');
    await page.locator('input').nth(1).fill(process.env.E2E_PASSWORD || 'CambiarMe123!');
    await page.getByText('Iniciar sesión', { exact: true }).click();
    const nodesResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/nodos' && r.ok());
    const linksResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/enlaces' && r.ok());
    await page.getByText('Nodos y Mapa', { exact: true }).first().click();
    const nodes = await (await nodesResponse).json();
    const links = await (await linksResponse).json();
    assert.ok(links.length > 0, 'Esta comprobación requiere enlaces seed');
    await page.waitForFunction(() => window.__mapSources.enlaces?.features.length > 0);
    const features = await page.evaluate(() => window.__mapSources.enlaces.features);
    assert.equal(features.length, links.length, 'Un arco por registro; sin RX fantasma');
    assert.ok(features.every(feature => feature.properties.leg === 'tx'));
    report.arcs = features.length;
    report.nodes = nodes.length;
    report.markers = await page.locator('.maplibregl-marker').count();
    assert.equal(report.markers, nodes.length);
    // Transformar el punto medio geográfico a la proyección inicial del mapa real.
    const line = features[0].geometry.coordinates;
    const mid = line[Math.floor(line.length / 2)];
    const canvas = page.locator('canvas.maplibregl-canvas');
    const box = await canvas.boundingBox();
    const mercatorY = lat => (1 - Math.log(Math.tan(Math.PI / 4 + lat * Math.PI / 360)) / Math.PI) / 2;
    const markerBoxes = await page.locator('.maplibregl-marker').evaluateAll(elements => elements.map(el => {
      const rect = el.getBoundingClientRect();
      return { x: rect.x + rect.width / 2, y: rect.y + rect.height / 2 };
    }));
    const ix = nodes.findIndex(n => n.longitud !== nodes[0].longitud);
    const iy = nodes.findIndex(n => n.latitud !== nodes[0].latitud);
    const x = markerBoxes[0].x + (mid[0] - nodes[0].longitud) * (markerBoxes[ix].x - markerBoxes[0].x) / (nodes[ix].longitud - nodes[0].longitud);
    const y = markerBoxes[0].y + (mercatorY(mid[1]) - mercatorY(nodes[0].latitud)) * (markerBoxes[iy].y - markerBoxes[0].y) / (mercatorY(nodes[iy].latitud) - mercatorY(nodes[0].latitud));
    assert.ok(x > box.x && x < box.x + box.width && y > box.y && y < box.y + box.height, 'Enlace seed dentro de la vista');
    // Auto-retry: el envío GeoJSON antecede al primer frame dibujado.
    for (let attempt = 0; attempt < 15; attempt++) {
      await page.mouse.click(x, y);
      try { await page.getByText('Eliminar enlace', { exact: true }).waitFor({ timeout: 1000 }); break; } catch { if (attempt === 14) throw new Error('El arco no responde al clic'); }
    }
    report.overlay = await page.getByText('Emite:', { exact: false }).isVisible();
    assert.equal(report.overlay, true);
    await page.screenshot({ path: path.join(output, 'paso-1-overlay.png'), fullPage: true });
    await page.keyboard.press('Escape');
    await page.getByText('Eliminar enlace', { exact: true }).waitFor({ state: 'hidden' });
    await page.screenshot({ path: path.join(output, 'paso-1-mapa.png'), fullPage: true });
    assert.deepEqual(report.errors, []);
    assert.deepEqual(report.httpErrors, []);
    assert.equal(report.failedRequests.filter(r => r.error !== 'net::ERR_ABORTED').length, 0);
    report.verdict = 'PASS';
  } catch (error) {
    report.verdict = 'FAIL';
    report.error = error.message;
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(path.join(output, 'paso-1-resultados.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    await browser.close();
  }
})();
