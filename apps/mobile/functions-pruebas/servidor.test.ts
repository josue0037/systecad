// Todo va al servidor propio (SERVIDOR_URL + SERVIDOR_CLAVE): la lista de
// técnicos (nombre y permiso), feedback, validaciones, nodos y el lienzo de Práctica.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { COOKIE, firmarSesion } from '../functions/_lib/sesion.ts';
import { onRequestPost as feedback } from '../functions/api/feedback.ts';
import { onRequestPost as validacion } from '../functions/api/validacion.ts';
import { onRequestGet as estado } from '../functions/api/estado.ts';
import { onRequestGet as practicaGet, onRequestPut as practicaPut } from '../functions/api/topologia.ts';
import { onRequestGet as fotoGet, onRequestPost as fotoPost } from '../functions/api/topologia/foto.ts';
import { onRequestGet as nodosGet, onRequestPost as nodosPost } from '../functions/api/nodos/[[ruta]].ts';

const SECRETO = 's'.repeat(40);
const ORIGEN = 'https://systecad.yskrow.com';
const SLUG = 'bateria-agm-12v-100ah-pl100d12v2';
const SERVIDOR = 'https://datos.example';
const CLAVE = 'c'.repeat(40);
const env = { SESION_SECRETO: SECRETO, TURNSTILE_SECRET: 'ts', SERVIDOR_URL: `${SERVIDOR}/`, SERVIDOR_CLAVE: CLAVE };

interface Llamada { url: string; metodo: string; auth?: string | null; cuerpo?: Record<string, unknown>; tecnico?: (string | null)[] }
const llamadas: Llamada[] = [];
let tecnico: Record<string, unknown> = { ok: true, registrado: true, nombre: 'Ana López', validador: true, terminos: '' };
let respuestaServidor: () => Response = () => Response.json({ ok: true });
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = String(entrada);
  if (url.includes('turnstile')) return Response.json({ success: true });
  const headers = new Headers(init?.headers);
  llamadas.push({ url, metodo: init?.method ?? 'GET', auth: headers.get('authorization'), cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined,
    tecnico: [headers.get('x-systecad-correo'), headers.get('x-systecad-nombre'), headers.get('x-systecad-validador')] });
  if (url === `${SERVIDOR}/api/beta/tecnicos/estado`) return Response.json(tecnico);
  if (url.startsWith('https://datos.example')) return respuestaServidor();
  throw new Error(`fetch inesperado ${url}`);
}) as typeof fetch;

const cookie = async () => `${COOKIE}=${await firmarSesion('tecnico@ejemplo.com', SECRETO)}`;
const peticion = async (cuerpo: unknown) => new Request(`${ORIGEN}/api/x`, {
  method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN, cookie: await cookie() }, body: JSON.stringify(cuerpo),
});
/** Lo que va al servidor además de preguntar quién es el técnico */
const alServidor = () => llamadas.filter(l => l.url.startsWith(SERVIDOR) && !l.url.endsWith('/tecnicos/estado'));

beforeEach(() => {
  llamadas.length = 0;
  tecnico = { ok: true, registrado: true, nombre: 'Ana López', validador: true, terminos: '' };
  respuestaServidor = () => Response.json({ ok: true });
});

describe('servidor propio', () => {
  test('quién es el técnico se pregunta al servidor con la clave y el correo de la sesión', async () => {
    await feedback({ request: await peticion({ tipo: 'error', texto: 'x', turnstile: 't', version: '0.17.0' }), env });
    const [t] = llamadas.filter(l => l.url.endsWith('/tecnicos/estado'));
    assert.equal(t.auth, `Bearer ${CLAVE}`);
    assert.deepEqual(t.cuerpo, { correo: 'tecnico@ejemplo.com' });
  });

  test('el feedback va al servidor con la clave, el correo de la sesión y el nombre registrado', async () => {
    const r = await feedback({ request: await peticion({ tipo: 'error', texto: '=HYPERLINK("x")', turnstile: 't', version: '0.17.0', nombre: 'Otro' }), env });
    assert.equal(r.status, 200);
    const [s] = alServidor();
    assert.equal(s.url, `${SERVIDOR}/api/beta/feedback`);
    assert.equal(s.auth, `Bearer ${CLAVE}`);
    assert.deepEqual([s.cuerpo?.correo, s.cuerpo?.nombre, s.cuerpo?.texto], ['tecnico@ejemplo.com', 'Ana López', '=HYPERLINK("x")']);
  });

  test('la validación pide permiso al servidor y se guarda en el servidor', async () => {
    const r = await validacion({ request: await peticion({ ficha: SLUG, decision: 'RECHAZAR', motivo: 'Faltan puertos' }), env });
    assert.equal(r.status, 200);
    const [s] = alServidor();
    assert.equal(s.url, `${SERVIDOR}/api/beta/validaciones`);
    assert.deepEqual([s.cuerpo?.nombre, s.cuerpo?.decision, s.cuerpo?.motivo], ['Ana López', 'RECHAZAR', 'Faltan puertos']);
  });

  test('sin permiso de validador: 403 y el servidor no recibe nada', async () => {
    tecnico = { ...tecnico, validador: false };
    const r = await validacion({ request: await peticion({ ficha: SLUG, decision: 'VALIDAR' }), env });
    assert.equal(r.status, 403);
    assert.equal(alServidor().length, 0);
  });

  test('estado toma las validaciones por publicar del servidor', async () => {
    respuestaServidor = () => Response.json({ ok: true, pendientes: [{ ficha: SLUG, decision: 'VALIDAR', nombre: 'Ana López' }] });
    const r = await estado({ request: new Request(`${ORIGEN}/api/estado`, { headers: { cookie: await cookie() } }), env });
    assert.deepEqual(await r.json(), { correo: 'tecnico@ejemplo.com', nombre: 'Ana López', validador: true, pendientes: [{ ficha: SLUG, decision: 'VALIDAR', nombre: 'Ana López' }] });
    assert.deepEqual(alServidor().map(l => [l.url, l.metodo]), [[`${SERVIDOR}/api/beta/validaciones/abiertas`, 'GET']]);
  });

  test('las fallas del servidor dicen su código y nada más', async () => {
    const codigo = async () => (await (await feedback({ request: await peticion({ tipo: 'error', texto: 'x', turnstile: 't' }), env })).json() as { error: string }).error;
    respuestaServidor = () => new Response('<html>túnel caído</html>', { status: 530 });
    assert.match(await codigo(), /código S2/);
    respuestaServidor = () => Response.json({ ok: false, error: 'clave' }, { status: 401 });
    assert.match(await codigo(), /código S3/);
    respuestaServidor = () => { throw new TypeError('fetch failed'); };
    assert.match(await codigo(), /código S1/);
    respuestaServidor = () => Response.json({ ok: false, codigo: 'LIMITE', error: 'Llegaste al límite.' });
    assert.equal((await feedback({ request: await peticion({ tipo: 'error', texto: 'x', turnstile: 't' }), env })).status, 429);
  });

  test('sin SERVIDOR_CLAVE: 500 C1 y no se guarda nada', async () => {
    const r = await feedback({ request: await peticion({ tipo: 'error', texto: 'x', turnstile: 't' }), env: { ...env, SERVIDOR_CLAVE: undefined } });
    assert.equal(r.status, 500);
    assert.match(await r.text(), /código C1/);
    assert.equal(llamadas.filter(l => !l.url.includes('turnstile')).length, 0);
  });
});

describe('nodos compartidos', () => {
  const ID = '0b6f1c1e-7d1a-4c5e-9a55-1f2e3d4c5b6a';
  const leer = async (ruta: string[]) => nodosGet({ request: new Request(`${ORIGEN}/api/nodos/${ruta.join('/')}`, { headers: { cookie: await cookie() } }), env, params: { ruta } });
  const escribir = async (ruta: string[], cuerpo: unknown, extra: Record<string, string> = {}) => nodosPost({
    request: new Request(`${ORIGEN}/api/nodos/${ruta.join('/')}`, { method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN, cookie: await cookie(), ...extra }, body: JSON.stringify(cuerpo) }),
    env, params: { ruta } });

  test('reenvía con la clave y el técnico verificado (nombre y permiso registrados)', async () => {
    respuestaServidor = () => Response.json({ ok: true, nodos: [{ id: ID, nombre: 'Torre' }] });
    const r = await leer([]);
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { nodos: [{ id: ID, nombre: 'Torre' }] });
    const [s] = alServidor();
    assert.equal(s.url, `${SERVIDOR}/api/beta/nodos`);
    assert.equal(s.auth, `Bearer ${CLAVE}`);
    assert.deepEqual(s.tecnico, ['tecnico@ejemplo.com', encodeURIComponent('Ana López'), '1']);
  });

  test('solo rutas conocidas; lo demás ni llega al servidor', async () => {
    for (const ruta of [['../usuarios'], [ID, 'otra'], [ID, 'versiones', 'x'], [ID, 'propuestas', 'x'], ['no-es-id']]) assert.equal((await leer(ruta)).status, 404, ruta.join('/'));
    assert.equal(alServidor().length, 0);
    await leer([ID, 'versiones', '3']);
    assert.equal(alServidor()[0].url, `${SERVIDOR}/api/beta/nodos/${ID}/versiones/3`);
  });

  test('el "no tienes acceso" del servidor llega tal cual', async () => {
    respuestaServidor = () => Response.json({ ok: false, error: 'No existe ese nodo o no tienes acceso.' }, { status: 404 });
    const r = await leer([ID]);
    assert.equal(r.status, 404);
    assert.deepEqual(await r.json(), { error: 'No existe ese nodo o no tienes acceso.' });
  });

  test('compartir manda el nodo; desde otro sitio, 403 sin llegar al servidor', async () => {
    tecnico = { ...tecnico, validador: false };
    const r = await escribir([], { datos: '{"formato":1,"datos":{}}' });
    assert.equal(r.status, 200);
    assert.deepEqual(alServidor()[0].tecnico?.[2], '0', 'el servidor decide con validador=0');
    assert.equal((await escribir([], { datos: '{}' }, { origin: 'https://evil.example' })).status, 403);
    assert.equal(alServidor().length, 1);
  });

  test('si ya no está en la lista de técnicos: 401', async () => {
    tecnico = { ok: true, registrado: false };
    assert.equal((await leer([])).status, 401);
    assert.equal(alServidor().length, 0);
  });

  test('avisos: listar, publicar con fotos y descartar; la foto se guarda en caché', async () => {
    const AVISO = '1a2b3c4d-1111-4222-8333-944455566677';
    await leer([ID, 'avisos']);
    const foto = 'data:image/jpeg;base64,' + 'A'.repeat(700_000);
    assert.equal((await escribir([ID, 'avisos'], { version: 1, tipo: 'reporte', motivo: 'roto', texto: 'Roto', fotos: [foto, foto, foto] })).status, 200,
      'tres fotos grandes caben');
    assert.equal((await escribir([ID, 'avisos', AVISO, 'descartar'], {})).status, 200);
    assert.deepEqual(alServidor().map(s => s.url), [`${SERVIDOR}/api/beta/nodos/${ID}/avisos`, `${SERVIDOR}/api/beta/nodos/${ID}/avisos`,
      `${SERVIDOR}/api/beta/nodos/${ID}/avisos/${AVISO}/descartar`]);
    respuestaServidor = () => Response.json({ ok: true, uri: 'data:image/jpeg;base64,AA' });
    const r = await leer(['fotos', AVISO]);
    assert.equal(r.status, 200);
    assert.match(r.headers.get('cache-control') ?? '', /max-age/);
    for (const ruta of [[ID, 'avisos', 'x', 'descartar'], [ID, 'avisos', AVISO, 'borrar'], ['fotos', 'x']]) {
      assert.equal(ruta[0] === 'fotos' ? (await leer(ruta)).status : (await escribir(ruta, {})).status, 404, ruta.join('/'));
    }
  });

  test('propuestas: mandar con el nodo y fotos, revisar; acciones desconocidas no pasan', async () => {
    const P = '2b3c4d5e-2222-4333-8444-a55566677788';
    const foto = 'data:image/jpeg;base64,' + 'A'.repeat(700_000);
    const nodo = JSON.stringify({ formato: 1, datos: { devices: {} }, relleno: 'x'.repeat(1_400_000) });
    assert.equal((await escribir([ID, 'propuestas'], { base: 1, datos: nodo, texto: 'Cambio', fotos: [foto, foto, foto, foto] })).status, 200,
      'nodo grande y cuatro fotos caben');
    await leer([ID, 'propuestas']);
    await leer([ID, 'propuestas', P]);
    assert.equal((await escribir([ID, 'propuestas', P, 'aprobar'], {})).status, 200);
    assert.equal((await escribir([ID, 'propuestas', P, 'rechazar'], { motivo: 'No coincide' })).status, 200);
    assert.deepEqual(alServidor().map(s => s.url.replace(`${SERVIDOR}/api/beta/nodos/${ID}`, '')),
      ['/propuestas', '/propuestas', `/propuestas/${P}`, `/propuestas/${P}/aprobar`, `/propuestas/${P}/rechazar`]);
    assert.equal((await escribir([ID, 'propuestas', P, 'borrar'], {})).status, 404);
  });

  test('publicar directo y restaurar una versión pasan; otras rutas de versiones no', async () => {
    const nodo = JSON.stringify({ formato: 1, datos: { devices: {} }, relleno: 'x'.repeat(1_400_000) });
    assert.equal((await escribir([ID, 'publicar'], { base: 3, datos: nodo, texto: 'Corrijo la serie' })).status, 200, 'un nodo grande cabe');
    assert.equal((await escribir([ID, 'versiones', '2', 'restaurar'], { motivo: 'Fue un error' })).status, 200);
    assert.deepEqual(alServidor().map(s => s.url.replace(`${SERVIDOR}/api/beta/nodos/${ID}`, '')), ['/publicar', '/versiones/2/restaurar']);
    assert.equal((await escribir([ID, 'archivar'], { motivo: 'Repetido' })).status, 200);
    assert.equal((await escribir([ID, 'recuperar'], {})).status, 200);
    for (const ruta of [[ID, 'versiones', 'x', 'restaurar'], [ID, 'versiones', '2', 'borrar'], [ID, 'versiones', '2'], [ID, 'borrar']])
      assert.equal((await escribir(ruta, { motivo: 'x' })).status, 404, ruta.join('/'));
  });

  test('sin servidor configurado: 500 C1', async () => {
    const r = await nodosGet({ request: new Request(`${ORIGEN}/api/nodos`, { headers: { cookie: await cookie() } }), env: { ...env, SERVIDOR_URL: undefined }, params: {} });
    assert.equal(r.status, 500);
    assert.match(await r.text(), /código C1/);
  });
});

describe('lienzo común de Práctica', () => {
  const FOTO = '3c4d5e6f-3333-4444-8555-b66677788899';
  const pedir = async (ruta: string, init: RequestInit = {}) => new Request(`${ORIGEN}${ruta}`, { ...init, headers: { 'content-type': 'application/json', origin: ORIGEN, cookie: await cookie(), ...(init.headers as Record<string, string> ?? {}) } });

  test('leer pide la topología al servidor y la devuelve sin "ok"', async () => {
    respuestaServidor = () => Response.json({ ok: true, revision: 4, topologia: { a: 1 }, autor: 'Luis', actualizado: '2026-12-14T00:00:00.000Z' });
    const r = await practicaGet({ request: await pedir('/api/topologia'), env });
    assert.deepEqual(await r.json(), { revision: 4, topologia: { a: 1 }, autor: 'Luis', actualizado: '2026-12-14T00:00:00.000Z' });
    assert.deepEqual(alServidor().map(l => [l.url, l.metodo]), [[`${SERVIDOR}/api/beta/practica`, 'GET']]);
  });

  test('guardar manda revisión, topología y quién guarda; un conflicto llega como 409', async () => {
    respuestaServidor = () => Response.json({ ok: true, revision: 5, autor: 'Ana López', actualizado: 'x' });
    const r = await practicaPut({ request: await pedir('/api/topologia', { method: 'PUT', body: JSON.stringify({ revision: 4, topologia: { b: 2 } }) }), env });
    assert.equal(r.status, 200);
    const [s] = alServidor();
    assert.deepEqual([s.url, s.metodo, s.cuerpo], [`${SERVIDOR}/api/beta/practica`, 'POST', { revision: 4, topologia: { b: 2 } }]);
    assert.deepEqual(s.tecnico, ['tecnico@ejemplo.com', encodeURIComponent('Ana López'), '1']);
    respuestaServidor = () => Response.json({ ok: true, conflicto: true, revision: 6, autor: 'Luis', actualizado: 'y' });
    assert.equal((await practicaPut({ request: await pedir('/api/topologia', { method: 'PUT', body: JSON.stringify({ revision: 4, topologia: { b: 2 } }) }), env })).status, 409);
  });

  test('revisión o topología no válidas: 400 sin llegar al servidor; sin registro, 401', async () => {
    for (const cuerpo of [{ revision: -1, topologia: {} }, { revision: 1, topologia: [] }, { revision: '1', topologia: {} }])
      assert.equal((await practicaPut({ request: await pedir('/api/topologia', { method: 'PUT', body: JSON.stringify(cuerpo) }), env })).status, 400);
    assert.equal(alServidor().length, 0);
    tecnico = { ok: true, registrado: false };
    assert.equal((await practicaGet({ request: await pedir('/api/topologia'), env })).status, 401);
    assert.equal(alServidor().length, 0);
  });

  test('una foto se sube al servidor y se sirve como imagen privada', async () => {
    respuestaServidor = () => Response.json({ ok: true, id: FOTO });
    const r = await fotoPost({ request: await pedir('/api/topologia/foto', { method: 'POST', body: JSON.stringify({ data: 'data:image/jpeg;base64,/9j/AA==' }) }), env });
    assert.deepEqual(await r.json(), { id: FOTO, uri: `/api/topologia/foto?id=${FOTO}` });
    assert.equal(alServidor()[0].url, `${SERVIDOR}/api/beta/practica/fotos`);
    assert.equal((await fotoPost({ request: await pedir('/api/topologia/foto', { method: 'POST', body: JSON.stringify({ data: 'data:image/gif;base64,AA==' }) }), env })).status, 400);

    respuestaServidor = () => Response.json({ ok: true, mime: 'image/jpeg', base64: Buffer.from([0xff, 0xd8, 1]).toString('base64') });
    const f = await fotoGet({ request: await pedir(`/api/topologia/foto?id=${FOTO}`), env });
    assert.equal(f.status, 200);
    assert.equal(f.headers.get('content-type'), 'image/jpeg');
    assert.match(f.headers.get('cache-control') ?? '', /^private/);
    assert.deepEqual([...new Uint8Array(await f.arrayBuffer())], [0xff, 0xd8, 1]);
    respuestaServidor = () => Response.json({ ok: false, error: 'No se encontró la foto.' }, { status: 404 });
    assert.equal((await fotoGet({ request: await pedir(`/api/topologia/foto?id=${FOTO}`), env })).status, 404);
    assert.equal((await fotoGet({ request: await pedir('/api/topologia/foto?id=../x'), env })).status, 404);
  });
});
