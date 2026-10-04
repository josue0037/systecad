const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const output = __dirname;
(async () => {
  const report = { date: new Date().toISOString(), baseURL: 'http://localhost:8081', consoleErrors: [], pageErrors: [], failedRequests: [], httpErrors: [], checks: {} };
  const browser = await chromium.launch({ channel: 'msedge', headless: true });
  const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
  const page = await context.newPage();
  page.setDefaultTimeout(20000);
  page.on('console', message => { if (message.type() === 'error') report.consoleErrors.push(message.text()); });
  page.on('pageerror', error => report.pageErrors.push(error.message));
  page.on('requestfailed', request => report.failedRequests.push({ url: request.url(), error: request.failure()?.errorText }));
  page.on('response', response => { if (response.status() >= 400) report.httpErrors.push({ url: response.url(), status: response.status() }); });
  try {
    await page.goto(report.baseURL);
    await page.locator('input').nth(0).fill(process.env.E2E_EMAIL || 'admin@compuzells.local');
    await page.locator('input').nth(1).fill(process.env.E2E_PASSWORD || 'CambiarMe123!');
    const login = page.waitForResponse(r => r.url().includes('/auth/login') && r.request().method() === 'POST');
    await page.getByText('Iniciar sesión', { exact: true }).click();
    assert.equal((await login).status(), 200, 'Login through UI');
    report.checks.login = true;
    const nodesResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/nodos' && r.ok());
    const linksResponse = page.waitForResponse(r => new URL(r.url()).pathname === '/api/enlaces' && r.ok());
    await page.getByText('Nodos y Mapa', { exact: true }).first().click();
    const nodes = await (await nodesResponse).json();
    const links = await (await linksResponse).json();
    report.checks.nodeCount = nodes.length;
    report.checks.linkCount = links.length;
    await page.getByText('Editar', { exact: true }).first().waitFor();
    // Wait for either the reported worker failure or successful map markers.
    await page.waitForFunction(() => document.querySelectorAll('.maplibregl-marker').length > 0, { }, { timeout: 10000 }).catch(() => {});
    report.checks.markers = await page.locator('.maplibregl-marker').count();
    report.checks.canvas = await page.locator('canvas.maplibregl-canvas').count();
    await page.screenshot({ path: path.join(output, 'paso-0-mapa.png'), fullPage: true });
    await page.getByText('Editar', { exact: true }).first().click();
    await page.getByText('Editar nodo', { exact: true }).waitFor();
    report.checks.editModal = await page.getByText('Guardar cambios', { exact: true }).isVisible();
    assert.equal(report.checks.editModal, true);
    await page.waitForFunction(() => {
      const title = [...document.querySelectorAll('div')].find(el => el.textContent === 'Editar nodo');
      if (!title) return false;
      let opacity = 1;
      for (let el = title; el; el = el.parentElement) opacity *= Number(getComputedStyle(el).opacity);
      return opacity >= 0.99;
    });
    await page.screenshot({ path: path.join(output, 'paso-0-editar-nodo.png'), fullPage: true });
    await page.getByText('Cancelar', { exact: true }).click();
    await page.getByText('Editar nodo', { exact: true }).waitFor({ state: 'hidden' });
    report.checks.cancel = true;
    report.checks.workerFailure = report.failedRequests.some(r => r.url.includes('maplibre-gl-worker')) || report.pageErrors.some(e => e.includes('maplibre-gl-worker'));
    report.verdict = report.consoleErrors.length || report.pageErrors.length || report.failedRequests.length || report.httpErrors.length ? 'REQUIERE_CORRECCION' : 'PASS';
  } catch (error) {
    report.verdict = 'BLOCKED';
    report.error = error.message;
    process.exitCode = 1;
  } finally {
    fs.writeFileSync(path.join(output, 'paso-0-resultados.json'), JSON.stringify(report, null, 2));
    console.log(JSON.stringify(report, null, 2));
    await browser.close();
  }
})();


