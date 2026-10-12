import { chromium } from 'playwright';

const escenarios = [
  { id: 'a1100000-0000-4000-8000-000000000001', nombre: 'Sitio con CFE', equipos: 6, cables: 6 },
  { id: 'a1100000-0000-4000-8000-000000000002', nombre: 'Sitio solar', equipos: 3, cables: 4 },
];
const browser = await chromium.launch({ headless: true });
try {
  const page = await browser.newPage();
  const errores = [];
  page.on('pageerror', error => errores.push(error.message));
  await page.goto('http://127.0.0.1:8082', { waitUntil: 'commit' });
  await page.waitForFunction(() => document.body.innerText.includes('Seed:') ||
    document.body.innerText.includes('Nodos y Mapa'), undefined, { timeout: 60000 }).catch(() => {});
  const inicio = await page.locator('body').innerText();
  const credenciales = inicio.match(/Seed:\s*(\S+)\s*\/\s*(\S+)/);
  if (credenciales) {
    await page.locator('input').nth(0).fill(credenciales[1]);
    await page.locator('input').nth(1).fill(credenciales[2]);
    await page.getByText('Iniciar sesión').click();
  } else if (!(await page.getByText('Nodos y Mapa').first().isVisible())) {
    throw new Error(`No abrió el inicio local: ${inicio.replace(/Seed:[^\n]+/, 'Seed: [oculto]').slice(0, 180)}; errores: ${errores.join('; ')}`);
  }
  await page.getByText('Nodos y Mapa').first().waitFor();
  const resultados = await page.evaluate(async planes => {
    const token = JSON.parse(localStorage.getItem('compuzells-auth') ?? '{}')?.state?.accessToken;
    if (!token) throw new Error('No se recuperó el token local');
    const api = async (id, method = 'GET', body) => {
      const response = await fetch(`http://localhost:3000/api/topologia/${id}`, {
        method, headers: { Authorization: `Bearer ${token}`, 'Content-Type': 'application/json' },
        ...(body ? { body: JSON.stringify(body) } : {}),
      });
      const data = await response.json();
      if (!response.ok) throw new Error(`${method} ${id}: ${JSON.stringify(data)}`);
      return data;
    };
    const esencial = snapshot => ({ nombre: snapshot.diagram.name,
      equipos: Object.values(snapshot.devices).map(d => ({ id: d.id, modelo: d.modelId,
        x: d.x, y: d.y, ajustes: d.ajustes })).sort((a, b) => a.id.localeCompare(b.id)),
      cables: Object.values(snapshot.connections).map(c => ({ id: c.id, desde: c.sourceDeviceId,
        puertoDesde: c.sourcePort, hacia: c.targetDeviceId, puertoHacia: c.targetPort }))
        .sort((a, b) => a.id.localeCompare(b.id)) });
    const hechos = [];
    for (const plan of planes) {
      const antes = await api(plan.id);
      if (Object.keys(antes.devices).length !== plan.equipos || Object.keys(antes.connections).length !== plan.cables)
        throw new Error(`Conteos iniciales inesperados en ${plan.nombre}`);
      await api(plan.id, 'PUT', antes);
      const despues = await api(plan.id);
      if (JSON.stringify(esencial(antes)) !== JSON.stringify(esencial(despues)))
        throw new Error(`Guardado y recarga alteró equipos o cables en ${plan.nombre}`);
      hechos.push({ nombre: plan.nombre, equipos: plan.equipos, cables: plan.cables, persistencia: 'igual' });
    }
    return hechos;
  }, escenarios);
  console.log(JSON.stringify(resultados, null, 2));
} finally { await browser.close(); }
