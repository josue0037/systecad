// Feedback y validaciones con servidor propio (SERVIDOR_URL + SERVIDOR_CLAVE).
// La hoja sigue diciendo nombre y permiso; lo demás se guarda en el servidor.
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { COOKIE, firmarSesion } from '../functions/_lib/sesion.ts';
import { onRequestPost as feedback } from '../functions/api/feedback.ts';
import { onRequestPost as validacion } from '../functions/api/validacion.ts';
import { onRequestGet as estado } from '../functions/api/estado.ts';

const SECRETO = 's'.repeat(40);
const ORIGEN = 'https://systecad.yskrow.com';
const SLUG = 'bateria-agm-12v-100ah-pl100d12v2';
const SERVIDOR = 'https://datos.example';
const CLAVE = 'c'.repeat(40);
const env = { SESION_SECRETO: SECRETO, HOJA_URL: 'https://hoja.example/exec', HOJA_CLAVE: 'secreta', TURNSTILE_SECRET: 'ts', SERVIDOR_URL: `${SERVIDOR}/`, SERVIDOR_CLAVE: CLAVE };

interface Llamada { url: string; metodo: string; auth?: string | null; cuerpo?: Record<string, unknown> }
const llamadas: Llamada[] = [];
let tecnico: Record<string, unknown> = { ok: true, registrado: true, nombre: 'Ana López', validador: true, pendientes: [{ ficha: 'de-la-hoja', decision: 'VALIDAR', nombre: 'X' }] };
let respuestaServidor: () => Response = () => Response.json({ ok: true });
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = String(entrada);
  if (url.includes('turnstile')) return Response.json({ success: true });
  const headers = new Headers(init?.headers);
  llamadas.push({ url, metodo: init?.method ?? 'GET', auth: headers.get('authorization'), cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
  if (url.startsWith('https://hoja.example')) return Response.json(tecnico);
  if (url.startsWith('https://datos.example')) return respuestaServidor();
  throw new Error(`fetch inesperado ${url}`);
}) as typeof fetch;

const cookie = async () => `${COOKIE}=${await firmarSesion('tecnico@ejemplo.com', SECRETO)}`;
const peticion = async (cuerpo: unknown) => new Request(`${ORIGEN}/api/x`, {
  method: 'POST', headers: { 'content-type': 'application/json', origin: ORIGEN, cookie: await cookie() }, body: JSON.stringify(cuerpo),
});
const alServidor = () => llamadas.filter(l => l.url.startsWith(SERVIDOR));

beforeEach(() => {
  llamadas.length = 0;
  tecnico = { ok: true, registrado: true, nombre: 'Ana López', validador: true, pendientes: [{ ficha: 'de-la-hoja', decision: 'VALIDAR', nombre: 'X' }] };
  respuestaServidor = () => Response.json({ ok: true });
});

describe('con servidor propio', () => {
  test('el feedback va al servidor con la clave, el correo de la sesión y el nombre de Tecnicos', async () => {
    const r = await feedback({ request: await peticion({ tipo: 'error', texto: '=HYPERLINK("x")', turnstile: 't', version: '0.17.0', nombre: 'Otro' }), env });
    assert.equal(r.status, 200);
    const [s] = alServidor();
    assert.equal(s.url, `${SERVIDOR}/api/beta/feedback`);
    assert.equal(s.auth, `Bearer ${CLAVE}`);
    assert.deepEqual([s.cuerpo?.correo, s.cuerpo?.nombre, s.cuerpo?.texto], ['tecnico@ejemplo.com', 'Ana López', '=HYPERLINK("x")']);
    assert.equal(llamadas.filter(l => l.cuerpo?.accion === 'feedback').length, 0, 'no se escribe en la hoja');
  });

  test('la validación pide permiso a la hoja y se guarda en el servidor', async () => {
    const r = await validacion({ request: await peticion({ ficha: SLUG, decision: 'RECHAZAR', motivo: 'Faltan puertos' }), env });
    assert.equal(r.status, 200);
    const [s] = alServidor();
    assert.equal(s.url, `${SERVIDOR}/api/beta/validaciones`);
    assert.deepEqual([s.cuerpo?.nombre, s.cuerpo?.decision, s.cuerpo?.motivo], ['Ana López', 'RECHAZAR', 'Faltan puertos']);
  });

  test('sin "sí" en Validador: 403 y el servidor no recibe nada', async () => {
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

  test('sin SERVIDOR_CLAVE todo sigue yendo a la hoja', async () => {
    const r = await feedback({ request: await peticion({ tipo: 'error', texto: 'x', turnstile: 't' }), env: { ...env, SERVIDOR_CLAVE: undefined } });
    assert.equal(r.status, 200);
    assert.equal(alServidor().length, 0);
    assert.equal(llamadas.filter(l => l.cuerpo?.accion === 'feedback').length, 1);
  });
});
