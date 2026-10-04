// Prueba de integración del contrato de CONTENEDORES + REGLAS DE CONEXIÓN.
// Uso: node scripts/test-jerarquia.mjs
// Login → crea contenedores → verifica anidar/liberar/borrado → reglas de conexión.
const BASE = 'http://localhost:3000/api';

let fallos = 0;
function ok(nombre) { console.log(`   ✔ ${nombre}`); }
function falla(nombre, extra) { fallos++; console.error(`   ✘ ${nombre}${extra ? ` — ${extra}` : ''}`); }
async function req(method, path, body, token) {
  const res = await fetch(BASE + path, {
    method,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  let data = null;
  try { data = await res.json(); } catch { /* vacío */ }
  return { status: res.status, data };
}
function es400(r) { return r.status === 400; }
function msg(r) { return r.data?.message ?? `HTTP ${r.status}`; }

// ---------------------------------------------------------------------------
console.log('♦ Login admin');
const password = process.env.TEST_CATALOGO_ADMIN_PASSWORD;
if (!password) throw new Error('Define TEST_CATALOGO_ADMIN_PASSWORD para la prueba local');
const login = await req('POST', '/auth/login', { email: 'admin@compuzells.local', password });
if (login.status !== 200 && login.status !== 201) { falla('login', msg(login)); throw new Error('login falló'); }
ok('login');
const token = login.data.accessToken;

const nodos = await req('GET', '/nodos', null, token);
const centro = nodos.data.find((n) => n.nombreNodo === 'Torre Centro');
const norte = nodos.data.find((n) => n.nombreNodo === 'Torre Norte');
if (!centro || !norte) { falla('nodos', 'faltan nodos'); }

const catalogo = await req('GET', '/catalogo', null, token);
const rackCat = catalogo.data.find((c) => c.nombreModelo === 'Gabinete Rack 12U');
const switchCat = catalogo.data.find((c) => c.nombreModelo === 'LS108G Switch Gigabit 8 puertos');
const routerCat = catalogo.data.find((c) => c.nombreModelo === 'RB760IGS (hEX S)');
if (!rackCat || !switchCat || !routerCat) { falla('catalogo', 'faltan modelos'); }

// Verificar flag del catálogo semilla
if (rackCat.esContenedor === true && rackCat.esConectable === false) ok('catálogo Rack es contenedor + no conectable');
else falla('catálogo Rack flags', JSON.stringify({ e: rackCat.esContenedor, c: rackCat.esConectable }));
if (switchCat.esConectable === undefined || switchCat.esConectable === null) falla('catálogo Switch trae esConectable');
else ok('catálogo Switch tiene esConectable');

// ---------------------------------------------------------------------------
console.log('♦ Instancias base');
const mkInst = (cat, nodo, extra = {}) =>
  req('POST', '/instancias', { nodoId: nodo.id, catalogoId: cat.id, ...extra }, token);
let r = await mkInst(rackCat, centro, { posicionX: 300, posicionY: 250 });
if (r.status !== 201) { falla('crear RACK1', msg(r)); throw new Error('create falló'); }
const rack1 = r.data; ok(`RACK1 ${rack1.id.slice(0, 8)}…`);

r = await mkInst(rackCat, centro, { posicionX: 320, posicionY: 260 });
if (r.status !== 201) { falla('crear RACK2', msg(r)); throw new Error('create falló'); }
const rack2 = r.data; ok(`RACK2 ${rack2.id.slice(0, 8)}…`);

r = await mkInst(switchCat, centro);
if (r.status !== 201) { falla('crear SW', msg(r)); throw new Error('create falló'); }
const sw = r.data; ok(`SW ${sw.id.slice(0, 8)}…`);

r = await mkInst(routerCat, centro);
if (r.status !== 201) { falla('crear ROUTER', msg(r)); throw new Error('create falló'); }
const router = r.data; ok(`ROUTER ${router.id.slice(0, 8)}…`);

// ---------------------------------------------------------------------------
console.log('♦ Anidar (PATCH con instanciaPadreId + offsets)');
r = await req('PATCH', `/instancias/${sw.id}`, {
  instanciaPadreId: rack1.id,
  posicionX: 40,
  posicionY: 56,
}, token);
if (r.status !== 200) { falla('anidar SW en RACK1', msg(r)); }
else if (r.data.instanciaPadreId !== rack1.id) falla('anidar SW — response no trae instanciaPadreId');
else ok('anidar SW en RACK1 (offsets 40,56) → instanciaPadreId OK');

// Verificar que GET lo refleja
r = await req('GET', `/instancias/${sw.id}`, null, token);
if (r.data.instanciaPadreId === rack1.id && r.data.posicionX === 40) ok('GET refleja jerarquía + offset');
else falla('GET refleja jerarquía', JSON.stringify(r.data));

// Anidar en el CREATE directamente
r = await mkInst(switchCat, centro, { instanciaPadreId: rack1.id, posicionX: 40, posicionY: 132 });
if (r.status !== 201) { falla('create con instanciaPadreId', msg(r)); }
else { ok('create con instanciaPadreId directo'); await req('DELETE', `/instancias/${r.data.id}`, null, token); }

// ---------------------------------------------------------------------------
console.log('♦ Reglas de jerarquía (400s)');
// Anidar en un equipo NO contenedor
r = await req('PATCH', `/instancias/${sw.id}`, { instanciaPadreId: router.id }, token);
if (es400(r)) ok('anidar en equipo no-contenedor → 400');
else falla('anidar en no-contenedor (esperaba 400)', msg(r));

// Self
r = await req('PATCH', `/instancias/${rack1.id}`, { instanciaPadreId: rack1.id }, token);
if (es400(r)) ok('self → 400');
else falla('self (esperaba 400)', msg(r));

// Nodo cruzado: un rack en Torre Norte como padre de un equipo en Torre Centro
const rackNorte = await mkInst(rackCat, norte);
r = await req('PATCH', `/instancias/${sw.id}`, { instanciaPadreId: rackNorte.data.id }, token);
if (es400(r)) ok('padre de otro nodo → 400');
else falla('nodo cruzado (esperaba 400)', msg(r));

// Ciclo: RACK2 dentro de RACK1, y luego intentar RACK1 dentro de RACK2
r = await req('PATCH', `/instancias/${rack2.id}`, { instanciaPadreId: rack1.id, posicionX: 40, posicionY: 132 }, token);
if (r.status !== 200) { falla('anidar RACK2 en RACK1', msg(r)); }
else {
  ok('anidar RACK2 en RACK1 (contenedor en contenedor)');
  r = await req('PATCH', `/instancias/${rack1.id}`, { instanciaPadreId: rack2.id }, token);
  if (es400(r)) ok('ciclo (RACK1 en RACK2) → 400');
  else falla('ciclo (esperaba 400)', msg(r));
}

// ---------------------------------------------------------------------------
console.log('♦ Liberar desde el panel (PATCH {instanciaPadreId:null} sin pos)');
// SW estaba offset (40,56) bajo RACK1 (300,250) → absoluta esperada (340,306).
r = await req('PATCH', `/instancias/${sw.id}`, { instanciaPadreId: null }, token);
if (r.status !== 200) { falla('liberar SW', msg(r)); }
else if (r.data.instanciaPadreId !== null) falla('liberar SW — no quedó null');
else if (r.data.posicionX === 340 && r.data.posicionY === 306) ok('liberar SW → quedó en absoluta convertida (340,306)');
else falla('liberar SW — absoluta incorrecta', JSON.stringify({ x: r.data.posicionX, y: r.data.posicionY }));

// ---------------------------------------------------------------------------
console.log('♦ DELETE contenedor LIBERA hijos (no cascade)');
r = await req('PATCH', `/instancias/${sw.id}`, { instanciaPadreId: rack1.id, posicionX: 40, posicionY: 56 }, token);
ok('re-anidar SW en RACK1 antes del borrado');
r = await req('DELETE', `/instancias/${rack1.id}`, null, token);
if (r.status !== 200) { falla('DELETE RACK1', msg(r)); }
else {
  ok('DELETE RACK1');
  const swPost = await req('GET', `/instancias/${sw.id}`, null, token);
  if (swPost.data.instanciaPadreId === null) ok('SW liberado (instanciaPadreId null)');
  else falla('SW no liberado', swPost.data.instanciaPadreId);
  if (swPost.data.posicionX === 340 && swPost.data.posicionY === 306) ok('SW en absoluta convertida (340,306)');
  else falla('SW — absoluta incorrecta tras delete', JSON.stringify({ x: swPost.data.posicionX, y: swPost.data.posicionY }));
  const rack2Post = await req('GET', `/instancias/${rack2.id}`, null, token);
  if (rack2Post.data.instanciaPadreId === null) ok('RACK2 (nieto directo) liberado');
  else falla('RACK2 no liberado', rack2Post.data.instanciaPadreId);
  if (rack2Post.data.posicionX === 340 && rack2Post.data.posicionY === 382) ok('RACK2 en absoluta convertida (340,382)');
  else falla('RACK2 — absoluta incorrecta', JSON.stringify({ x: rack2Post.data.posicionX, y: rack2Post.data.posicionY }));
  const rack1Post = await req('GET', `/instancias/${rack1.id}`, null, token);
  if (rack1Post.status === 404) ok('RACK1 ya no existe (soft-deleted → 404)');
  else falla('RACK1 debería estar borrado', rack1Post.status);
}

// ---------------------------------------------------------------------------
console.log('♦ Reglas de conexión (400s + una válida)');
// Contenedor como extremo
r = await req('POST', '/conexiones', {
  instanciaOrigenId: rack2.id,
  puertoOrigen: 'A1',
  instanciaDestinoId: router.id,
  puertoDestino: 'B1',
}, token);
if (es400(r)) ok('conexión con contenedor de extremo → 400');
else falla('extremo contenedor (esperaba 400)', msg(r));

// Origen = destino
r = await req('POST', '/conexiones', {
  instanciaOrigenId: sw.id,
  puertoOrigen: 'P1',
  instanciaDestinoId: sw.id,
  puertoDestino: 'P1',
}, token);
if (es400(r)) ok('origen = destino → 400');
else falla('origen=destino (esperaba 400)', msg(r));

// Nodos distintos
const swNorte = await mkInst(switchCat, norte);
r = await req('POST', '/conexiones', {
  instanciaOrigenId: sw.id,
  puertoOrigen: 'P1',
  instanciaDestinoId: swNorte.data.id,
  puertoDestino: 'P2',
}, token);
if (es400(r)) ok('extremos de distinto nodo → 400');
else falla('nodos distintos (esperaba 400)', msg(r));

// Válida (el seed ya tiene router↔switch del mismo nodo, ambos conectables)
r = await req('POST', '/conexiones', {
  instanciaOrigenId: router.id,
  puertoOrigen: 'ETH-02',
  instanciaDestinoId: sw.id,
  puertoDestino: 'ETH-03',
  tipoCable: 'UTP_CAT6',
  etiqueta: 'TEST-JERARQUIA',
}, token);
if (r.status === 201) ok('conexión válida router↔switch creada');
else { falla('conexión válida', msg(r)); throw new Error('conexión válida falló'); }

// ---------------------------------------------------------------------------
console.log('♦ Reglas de cables (no se instancian ni son extremos de conexión)');
const cableCat = catalogo.data.find((c) => c.tipoDispositivo === 'CABLE');
if (!cableCat) {
  ok('skip: no hay CABLE en el catálogo');
} else {
  r = await req('POST', '/instancias', { nodoId: centro.id, catalogoId: cableCat.id, posicionX: 100, posicionY: 100 }, token);
  if (es400(r)) ok('crear instancia de CABLE → 400 (no colocable en topología)');
  else { falla('crear instancia CABLE (esperaba 400)', msg(r)); await req('DELETE', `/instancias/${r.data?.id}`, null, token); }
  const instCable = (await req('GET', '/instancias', null, token)).data.find(
    (i) => i.catalogo?.tipoDispositivo === 'CABLE',
  );
  if (instCable) {
    r = await req('POST', '/conexiones', {
      instanciaOrigenId: instCable.id,
      puertoOrigen: 'P1',
      instanciaDestinoId: sw.id,
      puertoDestino: 'P2',
    }, token);
    if (es400(r)) ok('conexión con extremo CABLE → 400 (se dibuja como línea entre puertos)');
    else falla('extremo CABLE (esperaba 400)', msg(r));
  } else {
    ok('skip: no hay instancia CABLE en BD para probar el extremo');
  }
}

// Limpieza: borrar la conexión de prueba y las instancias creadas
await req('DELETE', `/conexiones/${r.data.id}`, null, token);
for (const id of [sw.id, router.id, rack2.id, rackNorte.data.id, swNorte.data.id]) {
  await req('DELETE', `/instancias/${id}`, null, token);
}

console.log(`\n${fallos === 0 ? '✔ TODAS LAS PRUEBAS PASARON' : `✘ ${fallos} prueba(s) fallaron`}`);
process.exitCode = fallos === 0 ? 0 : 1;
