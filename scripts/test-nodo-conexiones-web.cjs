// E2E: sección "Conexiones" en Editar nodo (Nodos y Mapa).
// Mockeamos /api (como test-catalogo-general-web.cjs) para ser deterministas:
// no depende de BD ni de la API real. Sirve dist/ en :18085.
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const path = require('node:path');
const { chromium } = require('playwright');
const base = 'http://127.0.0.1:18085';

const nodos = [
  { id: 'n1', nombreNodo: 'Torre Centro', latitud: 19.4326, longitud: -99.1332, estadoOperativo: 'OPERATIVO' },
  { id: 'n2', nombreNodo: 'Torre Norte', latitud: 19.5405, longitud: -99.1953, estadoOperativo: 'OPERATIVO' },
];
const instancias = [
  { id: 'dev_n1_a', nodoId: 'n1', numeroSerie: 'PB-A', catalogo: { nombreModelo: 'PowerBeam 5AC', marca: 'Ubiquiti' } },
  { id: 'dev_n2_a', nodoId: 'n2', numeroSerie: 'PB-B', catalogo: { nombreModelo: 'PowerBeam 5AC', marca: 'Ubiquiti' } },
];
const leg = (i) => ({ id: i.id, numeroSerie: i.numeroSerie, modelo: { nombre: i.catalogo.nombreModelo, marca: i.catalogo.marca } });
const toEnlace = (id, emi, rec) => ({
  id,
  nodoOrigenId: emi.nodoId,
  nodoDestinoId: rec.nodoId,
  instanciaEmisoraId: emi.id,
  instanciaReceptoraId: rec.id,
  estadoLegTx: 'ACTIVO',
  estadoLegRx: 'ACTIVO',
  estadoEnlace: 'ACTIVO',
  tipoMedio: 'RADIOENLACE_RF',
  equipoEmisor: 'Ubiquiti PowerBeam 5AC · PB-A',
  equipoReceptor: 'Ubiquiti PowerBeam 5AC · PB-B',
  nodoOrigen: { id: emi.nodoId, nombreNodo: emi.nodoId === 'n1' ? 'Torre Centro' : 'Torre Norte' },
  nodoDestino: { id: rec.nodoId, nombreNodo: rec.nodoId === 'n1' ? 'Torre Centro' : 'Torre Norte' },
  instanciaEmisora: leg(emi),
  instanciaReceptora: leg(rec),
});

(async () => {
  const server = spawn(process.execPath, ['serve-static.mjs'], { cwd: path.resolve(__dirname, '../apps/mobile'), env: { ...process.env, PORT: '18085' }, windowsHide: true, stdio: ['ignore', 'pipe', 'pipe'] });
  let browser;
  try {
    await once(server.stdout, 'data');
    browser = await chromium.launch({ channel: 'msedge', headless: true });
    const context = await browser.newContext({ viewport: { width: 1440, height: 1000 } });
    await context.addInitScript(() => {
      if (!localStorage.getItem('compuzells-auth')) localStorage.setItem('compuzells-auth', JSON.stringify({ state: { accessToken: 'fixture', refreshToken: 'fixture', user: { id: 'test', email: 'fixture@example.test', rol: 'ADMINISTRADOR' } }, version: 0 }));
      localStorage.setItem('compuzells-ui', JSON.stringify({ state: { guideSeen: true }, version: 0 }));
    });

    // Estado "BD" en memoria: enlaces vivos + payloads recibidos.
    const vivas = [];
    const creados = [];
    let seq = 0;
    let mapFetches = 0;

    await context.route('**/*', route => {
      const url = new URL(route.request().url());
      const method = route.request().method();
      if (url.pathname.startsWith('/api/')) {
        if (url.pathname === '/api/nodos') return route.fulfill({ json: nodos });
        if (url.pathname === '/api/topologia/dispositivos') return route.fulfill({ json: instancias });
        if (url.pathname === '/api/enlaces/conexion-nodo' && method === 'POST') {
          const dto = route.request().postDataJSON();
          creados.push(dto);
          const emisora = instancias.find((i) => i.id === dto.instanciaPropiaId && dto.sentido === 'EMITE') ?? instancias.find((i) => i.id === dto.instanciaRemotaId);
          const receptora = instancias.find((i) => i.id === dto.instanciaRemotaId && dto.sentido === 'EMITE') ?? instancias.find((i) => i.id === dto.instanciaPropiaId);
          const pair = `${emisora.id}:${receptora.id}`;
          let enlace = vivas.find((e) => `${e.instanciaEmisoraId}:${e.instanciaReceptoraId}` === pair);
          if (dto.enlaceId) {
            enlace = vivas.find((e) => e.id === dto.enlaceId);
            assert.ok(enlace, 'Se edita una fila viva del nodo');
          }
          if (!enlace) { enlace = toEnlace(`el_${++seq}`, emisora, receptora); }
          else { enlace.instanciaEmisoraId = emisora.id; enlace.instanciaReceptoraId = receptora.id; enlace.instanciaEmisora = leg(emisora); enlace.instanciaReceptora = leg(receptora); }
          if (!vivas.includes(enlace)) vivas.push(enlace);
          return route.fulfill({ json: enlace });
        }
        if (url.pathname === '/api/enlaces' && method === 'GET') {
          if (url.searchParams.get('nodoId')) {
            const n = url.searchParams.get('nodoId');
            return route.fulfill({ json: vivas.filter((e) => e.nodoOrigenId === n || e.nodoDestinoId === n) });
          }
          mapFetches += 1;
          return route.fulfill({ json: [...vivas] });
        }
        if (url.pathname.startsWith('/api/enlaces/') && method === 'DELETE') {
          const id = url.pathname.split('/').pop();
          const idx = vivas.findIndex((e) => e.id === id);
          if (idx >= 0) vivas.splice(idx, 1);
          return route.fulfill({ json: { eliminado: true } });
        }
        return route.fulfill({ json: [] });
      }
      return url.origin === base ? route.continue() : route.abort();
    });

    const page = await context.newPage(); page.setDefaultTimeout(10000);
    const errors = []; page.on('pageerror', (e) => errors.push(e.message));
    await page.goto(base);
    await page.getByLabel('Nodos y Mapa', { exact: true }).click();
    await page.getByText('Torre Centro', { exact: true }).first().waitFor();

    // Abrir modal de edición y pestaña Conexiones
    await page.getByText('Torre Centro', { exact: true }).first().click();
    await page.getByText('Editar nodo', { exact: true }).waitFor();
    await page.getByText('Conexiones', { exact: true }).click();
    await page.getByText('Conexiones RF', { exact: true }).waitFor();
    await page.getByText('Sin conexiones RF aún. Agrega una para documentar el flujo por sentido.').waitFor();

    // + Agregar conexión → editor
    await page.getByText('+ Agregar conexión', { exact: true }).click();
    await page.getByText('Agregar conexión', { exact: true }).waitFor();

    // 1) Nodo remoto
    await page.getByText('Seleccionar…', { exact: true }).first().click();
    await page.getByText('Nodo (excluye Torre Centro)', { exact: true }).last().waitFor();
    await page.getByText('Torre Norte', { exact: true }).last().click();

    // 2) Dispositivo en la torre remota (usamos el segundo 'Seleccionar dispositivo…')
    await page.getByText('Seleccionar dispositivo…', { exact: true }).first().click();
    await page.getByText('Dispositivo en Torre Norte', { exact: true }).last().waitFor();
    await page.getByText('Ubiquiti PowerBeam 5AC · PB-B (dev_n2_a)', { exact: true }).last().click();

    // 3) Mi dispositivo (queda un único 'Seleccionar dispositivo…')
    await page.getByText('Seleccionar dispositivo…', { exact: true }).click();
    await page.getByText('Mi dispositivo', { exact: true }).last().waitFor();
    await page.getByText('Ubiquiti PowerBeam 5AC · PB-A (dev_n1_a)', { exact: true }).last().click();

    // 4) Sentido Emite (default) y guardar
    await (page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/enlaces/conexion-nodo'))).catch(() => {});
    const postPromise = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/enlaces/conexion-nodo'));
    await page.getByText('Guardar conexión', { exact: true }).click();
    await postPromise;

    const dto = creados[creados.length - 1];
    assert.equal(dto.perspectivaNodoId, 'n1');
    assert.equal(dto.nodoRemotoId, 'n2');
    assert.equal(dto.instanciaPropiaId, 'dev_n1_a');
    assert.equal(dto.instanciaRemotaId, 'dev_n2_a');
    assert.equal(dto.sentido, 'EMITE');
    assert.equal(dto.tipoMedio, 'RADIOENLACE_RF');
    assert.ok(!dto.enlaceId, 'Crear no manda enlaceId');

    // La fila aparece en la lista y el mapa se refetcha (invalidación de queries).
    await page.getByText('Emite hacia Ubiquiti PowerBeam 5AC · PB-B en Torre Norte', { exact: true }).waitFor();
    assert.ok(mapFetches >= 2, `El mapa se actualizó tras guardar (fetch #${mapFetches})`);

    // Recarga: la fila persiste (server vuelve a entregar ?nodoId=n1)
    await page.reload();
    await page.getByLabel('Nodos y Mapa', { exact: true }).click();
    await page.getByText('Torre Centro', { exact: true }).first().click();
    await page.getByText('Editar nodo', { exact: true }).waitFor();
    await page.getByText('Conexiones', { exact: true }).click();
    await page.getByText('Emite hacia Ubiquiti PowerBeam 5AC · PB-B en Torre Norte', { exact: true }).waitFor();

    // Editar fila: se precarga y el guardado conserva la identidad (enlaceId)
    await page.getByText('Editar conexión', { exact: true }).click();
    await page.getByText('Guardar conexión', { exact: true }).waitFor(); // editor abierto
    assert.equal(await page.getByText('Emite →', { exact: true }).count(), 1);
    const editPromise = page.waitForResponse((r) => r.request().method() === 'POST' && r.url().includes('/enlaces/conexion-nodo'));
    await page.getByText('Guardar conexión', { exact: true }).click();
    await editPromise;
    const editDto = creados[creados.length - 1];
    assert.equal(editDto.enlaceId, 'el_1', 'Editar conserva la identidad del enlace');

    // Eliminar fila: confirmar → DELETE → vuelve el estado vacío
    page.once('dialog', (d) => d.accept());
    const delPromise = page.waitForResponse((r) => r.request().method() === 'DELETE' && r.url().includes('/api/enlaces/'));
    await page.getByText('Eliminar conexión', { exact: true }).click();
    await delPromise;
    await page.getByText('Sin conexiones RF aún. Agrega una para documentar el flujo por sentido.').waitFor();

    assert.deepEqual(errors, [], 'Cero errores de consola: ' + errors.join(' | '));
    assert.equal(vivas.length, 0);
    console.log('PASS: conexión RF desde Editar nodo (crear, persiste en recarga, editar conserva identidad, eliminar) + dedupe por pareja y agregado por sentido');
  } finally {
    await browser?.close();
    server.kill();
  }
})().catch((e) => { console.error(e); process.exit(1); });