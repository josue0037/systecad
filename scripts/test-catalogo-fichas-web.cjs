const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const { chromium } = require('playwright');

const base = 'http://127.0.0.1:18085';
const fichaPath = '/api/catalogo-general/modelos/m/ficha';
const fichaValida = {
  id: 'radio-prueba', modelo: 'Radio de prueba', marca: 'Acme', sigla: 'RF',
  vista: 'radio-cpe', rol: 'radio', fidelidad: { fuente: 'Manual de prueba' },
  frente: { pantalla: false, leds: [], botones: [] },
  puertos: [{ id: 'eth0', nombre: 'PoE', tipo: 'poe-in', conector: { familia: 'RJ45' }, poe: 'pasivo-24' }],
  estados: [],
};
let ficha = null;
let estado = 'BORRADOR';
let version = 0;
let puts = 0;
const modelo = {
  id: 'm', name: 'Radio de prueba', brand: 'Acme', model: 'R1', classificationId: 'cls', typeId: 'type',
  slug: 'radio-prueba', specifications: ['PoE 24 V'], source: 'https://example.test/manual', mvp: true,
};
const catalogo = () => ({
  deviceModels: { m: { ...modelo, fichaEstado: estado, fichaVersion: version } },
  classifications: [{ id: 'cls', label: 'Radio', icon: 'radio' }],
  deviceTypesByClassification: { cls: [{ id: 'type', label: 'CPE', icon: 'radio' }] },
});
const respuesta = () => ({ ficha, fichaEstado: estado, fichaVersion: version,
  validadoPor: estado === 'VALIDADA' ? { nombre: 'Técnico Experto', email: 'experto@compuzells.local' } : null,
  motivoRechazo: null });

(async () => {
  const server = spawn(process.execPath, ['serve-static.mjs'], {
    cwd: path.resolve(__dirname, '../apps/mobile'), env: { ...process.env, PORT: '18085' },
    windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'],
  });
  let browser;
  try {
    await once(server.stdout, 'data');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 1280, height: 900 } });
    await context.addInitScript(() => {
      if (!localStorage.getItem('compuzells-auth')) localStorage.setItem('compuzells-auth', JSON.stringify({
        state: { accessToken: 'fixture', refreshToken: 'fixture', user: { id: 'admin', email: 'admin@example.test', rol: 'ADMINISTRADOR' } }, version: 0,
      }));
      localStorage.setItem('compuzells-ui', JSON.stringify({ state: { guideSeen: true }, version: 0 }));
    });
    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      if (url.pathname === '/api/catalogo-general') return route.fulfill({ json: catalogo() });
      if (url.pathname === fichaPath) {
        if (route.request().method() === 'PUT') {
          assert.deepEqual(route.request().postDataJSON(), fichaValida);
          puts++; ficha = fichaValida; estado = 'BORRADOR'; version++;
        }
        return route.fulfill({ json: respuesta() });
      }
      if (url.pathname === fichaPath + '/enviar-revision') {
        assert.equal(estado, 'BORRADOR'); estado = 'EN_REVISION';
        return route.fulfill({ status: 201, json: respuesta() });
      }
      if (url.pathname === fichaPath + '/validar') {
        assert.equal(estado, 'EN_REVISION'); estado = 'VALIDADA';
        return route.fulfill({ status: 201, json: respuesta() });
      }
      if (url.pathname.startsWith('/api/')) return route.fulfill({ json: [] });
      return url.origin === base ? route.continue() : route.abort();
    });
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    const errors = [];
    page.on('pageerror', error => errors.push(error.message));
    await page.goto(base);
    await page.getByLabel('Catálogo general', { exact: true }).click();
    await page.getByTestId('catalog-model-m').waitFor();
    await page.getByLabel('Solo MVP').click();
    assert.equal(await page.getByTestId('catalog-model-m').count(), 1);
    await page.getByTestId('catalog-ficha-m').click();
    await page.getByTestId('ficha-json').fill('{inválido');
    await page.getByTestId('ficha-validar-formato').click();
    await page.getByTestId('ficha-errores').getByText(/JSON válido/).waitFor();
    await page.getByText('Guardar', { exact: true }).click();
    assert.equal(puts, 0, 'Una ficha inválida no se envía al servidor');
    await page.getByTestId('ficha-json').fill(JSON.stringify(fichaValida));
    await page.getByTestId('ficha-validar-formato').click();
    await page.getByTestId('ficha-resumen').getByText(/eth0.*poe-in.*RJ45/).waitFor();
    await page.getByText('Guardar', { exact: true }).click();
    await page.getByTestId('ficha-enviar').waitFor();
    assert.equal(puts, 1);
    await page.getByTestId('ficha-enviar').click();
    await page.getByText(/Estado: En revisión/).waitFor();
    await page.getByText('Cancelar', { exact: true }).click();
    await page.evaluate(() => {
      const auth = JSON.parse(localStorage.getItem('compuzells-auth'));
      auth.state.user = { id: 'expert', email: 'experto@example.test', rol: 'TECNICO_EXPERTO' };
      localStorage.setItem('compuzells-auth', JSON.stringify(auth));
    });
    await page.reload();
    await page.getByLabel('Catálogo general', { exact: true }).click();
    await page.getByTestId('catalog-ficha-m').click();
    await page.getByTestId('ficha-validar').click();
    await page.getByText(/Estado: Validada/).waitFor();
    await page.getByText('Cancelar', { exact: true }).click();
    await page.getByLabel('Filtrar VALIDADA').click();
    await page.getByTestId('catalog-model-m').getByText('Validada', { exact: true }).waitFor();
    assert.deepEqual(errors, []);
    console.log('PASS: JSON inválido, validación local, resumen, guardado, revisión, firma y filtro MVP/Validada');
  } finally { await browser?.close(); server.kill(); }
})().catch(error => { console.error(error); process.exitCode = 1; });
