import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const raiz = resolve(import.meta.dirname, '..');
const dir = resolve(raiz, 'packages/db/catalogo/fichas');
const salida = resolve(raiz, 'docs/checkpoints/alimentacion');
mkdirSync(salida, { recursive: true });
const slugs = ['linea-cfe', 'regleta-6-tomas', 'eliminador-hex-s-24v-1-2a',
  'mikrotik-hex-s-rb760igs', 'inyector-cambium-epmp3000-56v', 'cambium-epmp-3000'];
const fichas = Object.fromEntries(slugs.map(slug => [slug, JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8'))]));
const nodoId = 'a1100000-0000-4000-8000-000000000099';
const nodos = [{ id: nodoId, nombreNodo: 'Vista local · CFE y PoE', latitud: 19.4326, longitud: -99.1332,
  estadoOperativo: 'OPERATIVO', instanciasN: 6, direccionFisica: null, direccionIp: null,
  macAddress: null, potenciaDbm: null, frecuenciaGhz: null, alturaM: null, accesoFisico: null, responsable: null }];
const positions = [[70, 80], [510, 80], [980, 60], [1440, 60], [980, 400], [1440, 400]];
const deviceModels = Object.fromEntries(slugs.map(slug => [slug, { id: slug, name: fichas[slug].modelo,
  brand: fichas[slug].marca, model: fichas[slug].modelo, classificationId: 'alimentacion', typeId: 'equipo',
  mvp: true, fichaEstado: 'EN_REVISION' }]));
const devices = Object.fromEntries(slugs.map((slug, i) => [slug, { id: slug, modelId: slug,
  status: 'operativo', x: positions[i][0], y: positions[i][1], ajustes: {}, ports: [], photos: [], config: [] }]));
const lista = [
  ['ac-1', 'linea-cfe', 'ac-out-1', 'regleta-6-tomas', 'ac-in'],
  ['ac-2', 'regleta-6-tomas', 'ac-out-1', 'eliminador-hex-s-24v-1-2a', 'ac-in'],
  ['dc-p', 'eliminador-hex-s-24v-1-2a', 'dc-p', 'mikrotik-hex-s-rb760igs', 'dc-p'],
  ['dc-n', 'eliminador-hex-s-24v-1-2a', 'dc-n', 'mikrotik-hex-s-rb760igs', 'dc-n'],
  ['ac-3', 'regleta-6-tomas', 'ac-out-2', 'inyector-cambium-epmp3000-56v', 'ac-in'],
  ['poe', 'inyector-cambium-epmp3000-56v', 'poe-out', 'cambium-epmp-3000', 'eth0'],
];
const connections = Object.fromEntries(lista.map(([id, sourceDeviceId, sourcePort, targetDeviceId, targetPort]) =>
  [id, { id, sourceDeviceId, sourcePort, targetDeviceId, targetPort, cableTypeId: 'cable_energia' }]));
const snapshot = { diagram: { id: 'vista-local', name: 'Vista local · CFE y PoE', operativeStatus: 'operativo' },
  buildings: {}, containers: {}, deviceModels, devices, connections,
  catalogs: { containerTypes: [], classifications: [{ id: 'alimentacion', label: 'Alimentación' }],
    deviceTypesByClassification: { alimentacion: [{ id: 'equipo', label: 'Equipo' }] }, configFieldKeys: [],
    cableTypes: [{ id: 'cable_energia', label: 'Energía' }], protocols: [], portTypes: [] } };

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/api/**', async route => {
    const url = new URL(route.request().url());
    const ruta = url.pathname;
    const mock = ruta === '/api/nodos' ? nodos
      : ruta === `/api/topologia/${nodoId}` ? snapshot
        : ruta === '/api/catalogo-general/fichas' ? Object.fromEntries(
          (url.searchParams.get('modelos') ?? '').split(',').filter(Boolean).map(slug => [slug, fichas[slug]]).filter(([, ficha]) => ficha))
          : undefined;
    if (mock === undefined) return route.continue();
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(mock) });
  });
  const page = await context.newPage();
  const errores = [];
  page.on('pageerror', error => errores.push(error.message));
  await page.goto('http://127.0.0.1:8082', { waitUntil: 'commit', timeout: 30000 });
  await page.waitForTimeout(4000);
  const credenciales = (await page.locator('body').innerText()).match(/Seed:\s*(\S+)\s*\/\s*(\S+)/);
  if (!credenciales) throw new Error('No se encontraron credenciales de prueba locales');
  await page.locator('input').nth(0).fill(credenciales[1]);
  await page.locator('input').nth(1).fill(credenciales[2]);
  await page.getByText('Iniciar sesión').click();
  await page.getByText('Nodos y Mapa').first().click();
  await page.getByText('Topología').first().click();
  await page.waitForTimeout(3000);
  const cerrarGuia = page.getByText('No mostrar más');
  if (await cerrarGuia.isVisible()) await cerrarGuia.click();
  await page.getByText('Ajustar').first().click();
  await page.waitForTimeout(700);
  console.log(JSON.stringify({ texto: (await page.locator('body').innerText()).slice(0, 1000), errores }));
  for (const [ancho, alto] of [[1440, 900], [390, 844], [531, 613]]) {
    await page.setViewportSize({ width: ancho, height: alto });
    await page.waitForTimeout(600);
    await page.getByText('Ajustar').first().click();
    await page.waitForTimeout(600);
    await page.screenshot({ path: resolve(salida, `lienzo-${ancho}x${alto}-ajustado.png`), fullPage: true });
    if (ancho < 600) await page.getByLabel('Restablecer zoom').click();
    await page.waitForTimeout(400);
    await page.screenshot({ path: resolve(salida, `lienzo-${ancho}x${alto}.png`), fullPage: true });
  }
} finally { await browser.close(); }
