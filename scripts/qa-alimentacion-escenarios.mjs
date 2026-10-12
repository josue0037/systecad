import { chromium } from 'playwright';
import { readFileSync, mkdirSync } from 'node:fs';
import { resolve } from 'node:path';

const raiz = resolve(import.meta.dirname, '..');
const dir = resolve(raiz, 'packages/db/catalogo/fichas');
const salida = resolve(raiz, 'docs/checkpoints/alimentacion');
mkdirSync(salida, { recursive: true });
const slugs = ['linea-cfe', 'linea-cd-bateria-solar', 'regleta-6-tomas', 'bloque-distribucion-cd-6',
  'eliminador-hex-s-24v-1-2a', 'inyector-cambium-epmp3000-56v', 'convertidor-cd-12-9',
  'mikrotik-hex-s-rb760igs', 'router-wisp-tl-wr840n', 'cambium-epmp-3000',
  'bateria-agm-12v-100ah-pl100d12v2', 'inversor-ipower-280w-ip35011'];
const fichas = Object.fromEntries(slugs.map(slug => [slug, JSON.parse(readFileSync(resolve(dir, `${slug}.json`), 'utf8'))]));
const nodoId = 'a1100000-0000-4000-8000-000000000099';
const E = (id, slug, x, y = 120, ajustes = {}) => ({ id, slug, x, y, ajustes });
const C = (id, desde, puertoDesde, hacia, puertoHacia) => ({ id, desde, puertoDesde, hacia, puertoHacia });
const escenas = [
  { nombre: '01 CFE a hEX S', equipos: [E('red','linea-cfe',80),E('toma','regleta-6-tomas',560),E('fuente','eliminador-hex-s-24v-1-2a',1080),E('hex','mikrotik-hex-s-rb760igs',1510)],
    cables: [C('a','red','ac-out-1','toma','ac-in'),C('b','toma','ac-out-1','fuente','ac-in'),C('p','fuente','dc-p','hex','dc-p'),C('n','fuente','dc-n','hex','dc-n')] },
  { nombre: '02 Batería 12 a bloque y hEX S', equipos: [E('bat','linea-cd-bateria-solar',80,120,{voltaje:'12',origen:'batería'}),E('bloque','bloque-distribucion-cd-6',550),E('hex','mikrotik-hex-s-rb760igs',1100)],
    cables: [C('i+','bat','out-1-p','bloque','in-p'),C('i-','bat','out-1-n','bloque','in-n'),C('o+','bloque','out-1-p','hex','dc-p'),C('o-','bloque','out-1-n','hex','dc-n')] },
  { nombre: '03 Batería 24 a bloque y hEX S', equipos: [E('bat','linea-cd-bateria-solar',80,120,{voltaje:'24',origen:'batería'}),E('bloque','bloque-distribucion-cd-6',550),E('hex','mikrotik-hex-s-rb760igs',1100)],
    cables: [C('i+','bat','out-1-p','bloque','in-p'),C('i-','bat','out-1-n','bloque','in-n'),C('o+','bloque','out-1-p','hex','dc-p'),C('o-','bloque','out-1-n','hex','dc-n')] },
  { nombre: '04 Batería 12 a TL-WR840N', equipos: [E('bat','bateria-agm-12v-100ah-pl100d12v2',120),E('tp','router-wisp-tl-wr840n',600)],
    cables: [C('p','bat','t-p','tp','dc-p'),C('n','bat','t-n','tp','dc-n')] },
  { nombre: '05 Batería y reductor 12 a 9', equipos: [E('bat','bateria-agm-12v-100ah-pl100d12v2',100),E('conv','convertidor-cd-12-9',550),E('tp','router-wisp-tl-wr840n',1000)],
    cables: [C('i+','bat','t-p','conv','in-p'),C('i-','bat','t-n','conv','in-n'),C('o+','conv','out-p','tp','dc-p'),C('o-','conv','out-n','tp','dc-n')] },
  { nombre: '06 CFE a inyector y ePMP 3000', equipos: [E('red','linea-cfe',80),E('iny','inyector-cambium-epmp3000-56v',600),E('radio','cambium-epmp-3000',1050)],
    cables: [C('ac','red','ac-out-1','iny','ac-in'),C('poe','iny','poe-out','radio','eth0')] },
  { nombre: '07 hEX S 12 V a ePMP 3000', equipos: [E('bat','bateria-agm-12v-100ah-pl100d12v2',100),E('hex','mikrotik-hex-s-rb760igs',550),E('radio','cambium-epmp-3000',1050)],
    cables: [C('p','bat','t-p','hex','dc-p'),C('n','bat','t-n','hex','dc-n'),C('poe','hex','eth5','radio','eth0')] },
  { nombre: '08 Solo positivo al hEX S', equipos: [E('bat','bateria-agm-12v-100ah-pl100d12v2',100),E('hex','mikrotik-hex-s-rb760igs',600)],
    cables: [C('p','bat','t-p','hex','dc-p')] },
  { nombre: '09 Inversor a red CFE', equipos: [E('inv','inversor-ipower-280w-ip35011',100),E('red','linea-cfe',650)],
    cables: [C('x','inv','ac','red','ac-out-1')] },
];
const modelos = Object.fromEntries(slugs.map(slug => [slug, { id: slug, name: fichas[slug].modelo,
  brand: fichas[slug].marca, model: fichas[slug].modelo, classificationId: 'energia', typeId: 'equipo', mvp: true }]));
const catalogos = { containerTypes: [], classifications: [{ id: 'energia', label: 'Alimentación' }],
  deviceTypesByClassification: { energia: [{ id: 'equipo', label: 'Equipo' }] }, configFieldKeys: [],
  cableTypes: [{ id: 'cable_energia', label: 'Energía' }], protocols: [], portTypes: [] };
let escenaActual = escenas[0];
const snapshot = () => ({ diagram: { id: 'vista-local', name: escenaActual.nombre, operativeStatus: 'operativo' },
  buildings: {}, containers: {}, deviceModels: modelos,
  devices: Object.fromEntries(escenaActual.equipos.map(e => [e.id, { id: e.id, modelId: e.slug, x: e.x, y: e.y,
    ajustes: e.ajustes, status: 'operativo', photos: [], ports: [], config: [] }])),
  connections: Object.fromEntries(escenaActual.cables.map(c => [c.id, { id: c.id, sourceDeviceId: c.desde,
    sourcePort: c.puertoDesde, targetDeviceId: c.hacia, targetPort: c.puertoHacia, cableTypeId: 'cable_energia' }])),
  catalogs: catalogos });
const nodo = () => ({ id: nodoId, nombreNodo: 'Capacitación alimentación', latitud: 19.4326, longitud: -99.1332,
  estadoOperativo: 'OPERATIVO', instanciasN: escenaActual.equipos.length, direccionFisica: null, direccionIp: null });

const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext({ viewport: { width: 1440, height: 900 } });
  await context.route('**/api/**', async route => {
    const url = new URL(route.request().url()), path = url.pathname;
    const data = path === '/api/nodos' ? [nodo()] : path === `/api/topologia/${nodoId}` ? snapshot()
      : path === '/api/catalogo-general/fichas' ? Object.fromEntries((url.searchParams.get('modelos') ?? '')
        .split(',').filter(Boolean).map(slug => [slug, fichas[slug]]).filter(([, f]) => f)) : undefined;
    if (data === undefined) return route.continue();
    return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify(data) });
  });
  const page = await context.newPage();
  const errores = [];
  page.on('pageerror', error => errores.push(error.message));
  await page.goto('http://127.0.0.1:8082', { waitUntil: 'commit' });
  await page.waitForTimeout(4000);
  const credenciales = (await page.locator('body').innerText()).match(/Seed:\s*(\S+)\s*\/\s*(\S+)/);
  if (!credenciales) throw new Error('Faltan credenciales de prueba locales');
  await page.locator('input').nth(0).fill(credenciales[1]);
  await page.locator('input').nth(1).fill(credenciales[2]);
  await page.getByText('Iniciar sesión').click();
  await page.getByText('Nodos y Mapa').first().click();
  for (const [i, escena] of escenas.entries()) {
    escenaActual = escena;
    if (i) await page.getByText('Nodos', { exact: true }).first().click();
    await page.getByText('Topología').first().click();
    await page.waitForTimeout(1200);
    const cerrar = page.getByText('No mostrar más');
    if (await cerrar.isVisible()) await cerrar.click();
    await page.getByText('Ajustar').first().click();
    await page.waitForTimeout(500);
    await page.screenshot({ path: resolve(salida, `escenario-${String(i + 1).padStart(2, '0')}.png`) });
    console.log(`${escena.nombre}: captura guardada`);
  }
  if (errores.length) throw new Error(`Errores de navegador: ${errores.join('; ')}`);
} finally { await browser.close(); }
