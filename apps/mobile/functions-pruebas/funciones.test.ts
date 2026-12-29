// Pruebas de las funciones de la beta: node --test functions-pruebas/
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { olvidarLlaves } from '../functions/_lib/jwt.ts';
import { verificarGoogle } from '../functions/_lib/google.ts';
import { COOKIE, firmarSesion, leerSesion } from '../functions/_lib/sesion.ts';
import { leerFeedback, leerValidacion } from '../functions/_lib/entrada.ts';
import { onRequestPost as feedback } from '../functions/api/feedback.ts';
import { onRequestPost as validacion } from '../functions/api/validacion.ts';
import { onRequestGet as estado } from '../functions/api/estado.ts';
import { onRequestPost as entrar } from '../functions/api/sesion.ts';
import { onRequestPost as entrarApp } from '../functions/api/sesion-app.ts';
import { mismoOrigen } from '../functions/_lib/http.ts';
import { onRequest as puerta } from '../functions/_middleware.ts';
import { onRequestGet as config } from '../functions/api/config.ts';
import { TERMINOS_VERSION } from '../functions/_lib/terminos.ts';
import { readFileSync } from 'node:fs';

const CLIENTE = 'cliente.apps.googleusercontent.com';
const SECRETO = 's'.repeat(40);
const ORIGEN = 'https://systecad.yskrow.com';
const SLUG = 'bateria-agm-12v-100ah-pl100d12v2';

const b64 = (datos: Uint8Array | string) => Buffer.from(datos).toString('base64url');
const generar = () => crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const par = await generar();
const otro = await generar();
const jwk = await crypto.subtle.exportKey('jwk', par.publicKey);

async function firmar(reclamos: Record<string, unknown>, llave = par.privateKey, cabecera: Record<string, unknown> = { alg: 'RS256', kid: 'k1' }) {
  const cuerpo = `${b64(JSON.stringify(cabecera))}.${b64(JSON.stringify(reclamos))}`;
  const firma = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', llave, new TextEncoder().encode(cuerpo)));
  return `${cuerpo}.${b64(firma)}`;
}
const ahora = Date.now();
const google = (extra: Record<string, unknown> = {}) => ({ aud: CLIENTE, iss: 'https://accounts.google.com', email: 'Tecnico@Ejemplo.com', email_verified: true, name: 'Téc', exp: ahora / 1000 + 600, ...extra });

const llamadas: { url: string; cuerpo?: Record<string, unknown> }[] = [];
let respuestaServidor: Record<string, unknown> = { ok: true };
let turnstileOk = true;
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = String(entrada);
  if (url === 'https://www.googleapis.com/oauth2/v3/certs') return Response.json({ keys: [{ ...jwk, kid: 'k1' }] });
  if (url.includes('turnstile')) return Response.json({ success: turnstileOk });
  llamadas.push({ url, cuerpo: init?.body ? JSON.parse(String(init.body)) : undefined });
  return Response.json(respuestaServidor);
}) as typeof fetch;

const env = { GOOGLE_CLIENT_ID: CLIENTE, SESION_SECRETO: SECRETO, SERVIDOR_URL: 'https://datos.example', SERVIDOR_CLAVE: 'c'.repeat(40), TURNSTILE_SECRET: 'ts' };
const cookie = async (correo = 'tecnico@ejemplo.com', secreto = SECRETO) => `${COOKIE}=${await firmarSesion(correo, secreto)}`;
async function peticion(cuerpo: unknown, galleta?: string, extra: Record<string, string> = {}, ruta = '/api/x') {
  return new Request(`${ORIGEN}${ruta}`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', origin: ORIGEN, ...(galleta ? { cookie: galleta } : {}), ...extra },
    body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
  });
}
const ESTADO = 'https://datos.example/api/beta/tecnicos/estado';
const feedbackValido = { tipo: 'error', texto: 'No conecta', turnstile: 'tok', version: '0.1.0' };

beforeEach(() => { olvidarLlaves(); llamadas.length = 0; respuestaServidor = { ok: true }; turnstileOk = true; });

describe('token de Google', () => {
  test('acepta un token firmado y devuelve el correo en minúsculas', async () => {
    assert.deepEqual(await verificarGoogle(await firmar(google()), CLIENTE), { correo: 'tecnico@ejemplo.com', nombre: 'Téc' });
  });
  test('rechaza otra llave, otro cliente, otro emisor, vencido, correo sin verificar y alg none', async () => {
    const casos = [
      await firmar(google(), otro.privateKey),
      await firmar(google({ aud: 'otro-cliente' })),
      await firmar(google({ iss: 'https://evil.example' })),
      await firmar(google({ exp: ahora / 1000 - 1 })),
      await firmar(google({ email_verified: false })),
      await firmar(google({ email: undefined })),
      await firmar(google(), par.privateKey, { alg: 'none', kid: 'k1' }),
      await firmar(google(), par.privateKey, { alg: 'RS256', kid: 'desconocida' }),
      'basura', '',
    ];
    for (const token of casos) await assert.rejects(verificarGoogle(token, CLIENTE));
  });
  test('un token con el correo cambiado a mano ya no pasa la firma', async () => {
    const [c, , f] = (await firmar(google())).split('.');
    await assert.rejects(verificarGoogle(`${c}.${b64(JSON.stringify(google({ email: 'josue@ejemplo.com' })))}.${f}`, CLIENTE));
  });
});

describe('cookie de sesión', () => {
  const con = (valor: string) => new Request(ORIGEN, { headers: { cookie: valor } });
  test('se lee si la firma es nuestra y no ha vencido', async () => {
    assert.equal((await leerSesion(con(await cookie()), SECRETO))?.correo, 'tecnico@ejemplo.com');
  });
  test('no sirve firmada con otro secreto, alterada, vencida o sin secreto configurado', async () => {
    assert.equal(await leerSesion(con(await cookie('a@b.c', 'x'.repeat(40))), SECRETO), null);
    const [, firma] = (await firmarSesion('tecnico@ejemplo.com', SECRETO)).split('.');
    assert.equal(await leerSesion(con(`${COOKIE}=${b64(JSON.stringify({ correo: 'josue@ejemplo.com', exp: 9e9 }))}.${firma}`), SECRETO), null);
    const vieja = await firmarSesion('tecnico@ejemplo.com', SECRETO, ahora - 13 * 3600 * 1000);
    assert.equal(await leerSesion(con(`${COOKIE}=${vieja}`), SECRETO), null);
    assert.equal(await leerSesion(con(await cookie()), undefined), null);
    assert.equal(await leerSesion(con(await cookie()), 'corto'), null);
  });
});

describe('puerta (middleware)', () => {
  const pasar = async () => new Response('app');
  const pedir = (ruta: string, galleta?: string) => new Request(`${ORIGEN}${ruta}`, { headers: galleta ? { cookie: galleta } : {} });
  test('sin sesión: la app redirige a /entrar y la API responde 401', async () => {
    const r = await puerta({ request: pedir('/'), env, next: pasar });
    assert.equal(r.status, 302);
    assert.equal(r.headers.get('location'), '/entrar');
    assert.equal((await puerta({ request: pedir('/_expo/static/js/web/index.js'), env, next: pasar })).status, 302);
    assert.equal((await puerta({ request: pedir('/api/estado'), env, next: pasar })).status, 401);
  });
  test('la página de entrada y el login siempre pasan', async () => {
    for (const ruta of ['/entrar', '/entrar.js', '/api/sesion', '/api/config', '/terminos', '/privacidad.html', '/.well-known/assetlinks.json']) assert.equal(await (await puerta({ request: pedir(ruta), env, next: pasar })).text(), 'app');
  });
  test('con sesión pasa', async () => {
    assert.equal(await (await puerta({ request: pedir('/', await cookie()), env, next: pasar })).text(), 'app');
  });
});

describe('entrar', () => {
  test('correo aprobado: deja cookie HttpOnly, Secure y SameSite=Strict', async () => {
    respuestaServidor = { ok: true, registrado: true };
    const r = await entrar({ request: await peticion({ credencial: await firmar(google()), acepto: TERMINOS_VERSION }), env });
    assert.equal(r.status, 200);
    const galleta = r.headers.get('set-cookie') ?? '';
    assert.match(galleta, /^__Host-systecad=.+; Path=\/; Max-Age=43200; HttpOnly; Secure; SameSite=Strict$/);
    assert.equal(llamadas[0].cuerpo?.correo, 'tecnico@ejemplo.com');
    assert.equal(llamadas[0].cuerpo?.acepto, TERMINOS_VERSION);
  });
  test('una versión de términos que no es la vigente: 400 y no consulta al servidor', async () => {
    respuestaServidor = { ok: true, registrado: true, terminos: TERMINOS_VERSION };
    for (const acepto of [true, '2020-01-01', '']) {
      const r = await entrar({ request: await peticion({ credencial: await firmar(google()), acepto }), env });
      assert.equal(r.status, 400);
      assert.equal(r.headers.get('set-cookie'), null);
    }
    assert.equal(llamadas.length, 0);
  });
  test('ya aceptó la versión vigente: entra sin la casilla y el servidor no anota de nuevo', async () => {
    respuestaServidor = { ok: true, registrado: true, nombre: 'Téc', terminos: TERMINOS_VERSION };
    const r = await entrar({ request: await peticion({ credencial: await firmar(google()) }), env });
    assert.equal(r.status, 200);
    assert.deepEqual(await r.json(), { ok: true, nombre: 'Téc', correo: 'tecnico@ejemplo.com' });
    assert.match(r.headers.get('set-cookie') ?? '', /Max-Age=43200;/);
    assert.equal('acepto' in (llamadas[0].cuerpo ?? {}), false);
  });
  test('primera vez o términos nuevos: 409 TERMINOS y sin cookie hasta marcar la casilla', async () => {
    for (const terminos of [undefined, '', '2020-01-01']) {
      respuestaServidor = { ok: true, registrado: true, terminos };
      const r = await entrar({ request: await peticion({ credencial: await firmar(google()) }), env });
      assert.equal(r.status, 409);
      assert.equal((await r.json() as { codigo: string }).codigo, 'TERMINOS');
      assert.equal(r.headers.get('set-cookie'), null);
    }
  });
  test('correo no aprobado sin casilla: 403 (no se le piden términos)', async () => {
    respuestaServidor = { ok: true, registrado: false };
    assert.equal((await entrar({ request: await peticion({ credencial: await firmar(google()) }), env })).status, 403);
  });
  test('mantener la sesión abierta: cookie y firma de 30 días', async () => {
    respuestaServidor = { ok: true, registrado: true, terminos: TERMINOS_VERSION };
    const r = await entrar({ request: await peticion({ credencial: await firmar(google()), mantener: true }), env });
    const galleta = r.headers.get('set-cookie') ?? '';
    assert.match(galleta, /Max-Age=2592000; HttpOnly; Secure; SameSite=Strict$/);
    const sesion = await leerSesion(new Request(ORIGEN, { headers: { cookie: galleta.split(';')[0] } }), SECRETO);
    assert.ok(sesion && sesion.exp > Date.now() / 1000 + 29 * 24 * 3600);
    // solo true alarga la sesión
    const r2 = await entrar({ request: await peticion({ credencial: await firmar(google()), mantener: 'sí' }), env });
    assert.match(r2.headers.get('set-cookie') ?? '', /Max-Age=43200;/);
  });
  test('la página de entrada pide la misma versión de términos que el servidor', () => {
    const js = readFileSync(new URL('../public/entrar.js', import.meta.url), 'utf8');
    assert.match(js, new RegExp(`var TERMINOS = '${TERMINOS_VERSION}'`));
  });
  test('correo no aprobado: 403 y sin cookie', async () => {
    respuestaServidor = { ok: true, registrado: false };
    const r = await entrar({ request: await peticion({ credencial: await firmar(google()), acepto: TERMINOS_VERSION }), env });
    assert.equal(r.status, 403);
    assert.equal(r.headers.get('set-cookie'), null);
  });
  test('variables pegadas con espacios o salto de línea siguen funcionando', async () => {
    respuestaServidor = { ok: true, registrado: true };
    const sucio = Object.fromEntries(Object.entries(env).map(([k, v]) => [k, ` ${v}\n`]));
    const r = await entrar({ request: await peticion({ credencial: await firmar(google()), acepto: TERMINOS_VERSION }), env: sucio });
    assert.equal(r.status, 200);
    assert.equal(llamadas[0].url, ESTADO);
    assert.deepEqual(await (await config({ request: new Request(`${ORIGEN}/api/config`), env: sucio })).json(), { googleClientId: CLIENTE });
    assert.equal((await config({ request: new Request(`${ORIGEN}/api/config`), env: { GOOGLE_CLIENT_ID: ' \n' } })).status, 500);
  });
  test('token falso 401, desde otro sitio 403', async () => {
    assert.equal((await entrar({ request: await peticion({ credencial: await firmar(google(), otro.privateKey), acepto: TERMINOS_VERSION }), env })).status, 401);
    assert.equal((await entrar({ request: await peticion({ credencial: await firmar(google()), acepto: TERMINOS_VERSION }, undefined, { origin: 'https://evil.example' }), env })).status, 403);
  });
});

describe('entrar desde la app nativa', () => {
  const desdeApp = (cuerpo: unknown) => new Request(`${ORIGEN}/api/sesion-app`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(cuerpo) });
  test('correo aprobado: devuelve una sesión de 30 días que sirve como Bearer, sin cookie', async () => {
    respuestaServidor = { ok: true, registrado: true, nombre: 'Téc', terminos: TERMINOS_VERSION };
    const r = await entrarApp({ request: desdeApp({ credencial: await firmar(google()) }), env });
    assert.equal(r.status, 200);
    assert.equal(r.headers.get('set-cookie'), null);
    const d = await r.json() as { token: string; nombre: string; correo: string };
    assert.equal(d.nombre, 'Téc');
    assert.equal(d.correo, 'tecnico@ejemplo.com');
    const sesion = await leerSesion(new Request(ORIGEN, { headers: { authorization: `Bearer ${d.token}` } }), SECRETO);
    assert.ok(sesion && sesion.exp > Date.now() / 1000 + 29 * 24 * 3600);
  });
  test('términos pendientes: 409 con la versión vigente, y con ella entra', async () => {
    respuestaServidor = { ok: true, registrado: true };
    const r = await entrarApp({ request: desdeApp({ credencial: await firmar(google()) }), env });
    assert.equal(r.status, 409);
    const d = await r.json() as { codigo: string; terminos: string };
    assert.equal(d.codigo, 'TERMINOS');
    assert.equal(d.terminos, TERMINOS_VERSION);
    const r2 = await entrarApp({ request: desdeApp({ credencial: await firmar(google()), acepto: d.terminos }), env });
    assert.equal(r2.status, 200);
    assert.equal(llamadas.at(-1)?.cuerpo?.acepto, TERMINOS_VERSION);
  });
  test('no aprobado 403, token falso 401, otro cliente de Google 401', async () => {
    respuestaServidor = { ok: true, registrado: false };
    assert.equal((await entrarApp({ request: desdeApp({ credencial: await firmar(google()) }), env })).status, 403);
    assert.equal((await entrarApp({ request: desdeApp({ credencial: await firmar(google(), otro.privateKey) }), env })).status, 401);
    assert.equal((await entrarApp({ request: desdeApp({ credencial: await firmar(google({ aud: 'otro.apps.googleusercontent.com' })) }), env })).status, 401);
  });
  test('la puerta deja pasar el login de la app y la sesión en Bearer', async () => {
    const pasar = async () => new Response('app');
    assert.equal(await (await puerta({ request: new Request(`${ORIGEN}/api/sesion-app`), env, next: pasar })).text(), 'app');
    const token = await firmarSesion('tecnico@ejemplo.com', SECRETO);
    assert.equal(await (await puerta({ request: new Request(`${ORIGEN}/api/estado`, { headers: { authorization: `Bearer ${token}` } }), env, next: pasar })).text(), 'app');
    assert.equal((await puerta({ request: new Request(`${ORIGEN}/api/estado`, { headers: { authorization: 'Bearer basura' } }), env, next: pasar })).status, 401);
  });
  test('con Bearer no se pide Origin; sin Bearer, otro origen sigue rechazado', async () => {
    const token = await firmarSesion('tecnico@ejemplo.com', SECRETO);
    assert.doesNotThrow(() => mismoOrigen(new Request(`${ORIGEN}/api/feedback`, { method: 'POST', headers: { authorization: `Bearer ${token}` } })));
    assert.throws(() => mismoOrigen(new Request(`${ORIGEN}/api/feedback`, { method: 'POST', headers: { origin: 'https://evil.example' } })));
  });
});

describe('entrada', () => {
  test('feedback: tipos cerrados, largos máximos y ficha del catálogo', () => {
    assert.equal(leerFeedback(feedbackValido).texto, 'No conecta');
    assert.throws(() => leerFeedback({ ...feedbackValido, tipo: 'admin' }));
    assert.throws(() => leerFeedback({ ...feedbackValido, texto: 'x'.repeat(2001) }));
    assert.throws(() => leerFeedback({ ...feedbackValido, ficha: '../../etc' }));
    assert.throws(() => leerFeedback({ ...feedbackValido, ficha: 'constructor' }));
    assert.throws(() => leerFeedback({ ...feedbackValido, texto: 42 }));
  });
  test('validación: solo fichas en revisión y rechazo con motivo', () => {
    assert.equal(leerValidacion({ ficha: SLUG, decision: 'VALIDAR' }).decision, 'VALIDAR');
    assert.throws(() => leerValidacion({ ficha: SLUG, decision: 'RECHAZAR' }));
    assert.throws(() => leerValidacion({ ficha: SLUG, decision: 'ADMIN' }));
  });
});

describe('/api/feedback', () => {
  test('quién lo manda sale de la sesión: correo y nombre del cuerpo se ignoran', async () => {
    const r = await feedback({ request: await peticion({ ...feedbackValido, correo: 'josue@ejemplo.com', nombre: 'Josue' }, await cookie()), env });
    assert.equal(r.status, 200);
    assert.deepEqual(llamadas.map(l => l.url), [ESTADO, 'https://datos.example/api/beta/feedback']);
    assert.equal(llamadas[1].cuerpo?.correo, 'tecnico@ejemplo.com');
    // sin nombre registrado firma con el correo, nunca con lo que manda el navegador
    assert.equal(llamadas[1].cuerpo?.nombre, 'tecnico@ejemplo.com');
  });
  test('sin sesión 401, otro sitio 403, sin Turnstile 403, cuerpo grande 413, no JSON 400', async () => {
    const galleta = await cookie();
    assert.equal((await feedback({ request: await peticion(feedbackValido), env })).status, 401);
    assert.equal((await feedback({ request: await peticion(feedbackValido, galleta, { origin: 'https://evil.example' }), env })).status, 403);
    turnstileOk = false;
    assert.equal((await feedback({ request: await peticion(feedbackValido, galleta), env })).status, 403);
    turnstileOk = true;
    assert.equal((await feedback({ request: await peticion({ ...feedbackValido, texto: 'x'.repeat(70000) }, galleta), env })).status, 413);
    assert.equal((await feedback({ request: await peticion('hola', galleta, { 'content-type': 'text/plain' }), env })).status, 400);
    assert.equal(llamadas.length, 0);
  });
  test('sin configuración responde 500 sin detalles y no guarda', async () => {
    const r = await feedback({ request: await peticion(feedbackValido, await cookie()), env: { ...env, TURNSTILE_SECRET: undefined } });
    assert.equal(r.status, 500);
    const texto = await r.text();
    assert.doesNotMatch(texto, /TURNSTILE/);
    assert.match(texto, /código C1/);
  });
  test('las fallas del servidor dicen su código y nada más', async () => {
    respuestaServidor = { ok: false, error: 'error interno' };
    const r = await feedback({ request: await peticion(feedbackValido, await cookie()), env });
    assert.equal(((await r.json()) as { error: string }).error, 'No se pudo completar (código S4). Intenta más tarde.');
  });
  test('el límite diario del servidor llega como 429', async () => {
    respuestaServidor = { ok: false, codigo: 'LIMITE', error: 'Llegaste al límite de 20 envíos por día.' };
    assert.equal((await feedback({ request: await peticion(feedbackValido, await cookie()), env })).status, 429);
  });
});

describe('/api/validacion y /api/estado', () => {
  test('quien no es validador recibe 403', async () => {
    respuestaServidor = { ok: true, registrado: true, validador: false };
    const r = await validacion({ request: await peticion({ ficha: SLUG, decision: 'VALIDAR' }, await cookie()), env });
    assert.equal(r.status, 403);
  });
  test('un validador registra la decisión con su correo de sesión', async () => {
    respuestaServidor = { ok: true, registrado: true, validador: true, nombre: 'Ana' };
    const r = await validacion({ request: await peticion({ nombre: 'Josue', ficha: SLUG, decision: 'RECHAZAR', motivo: 'Faltan puertos' }, await cookie()), env });
    assert.equal(r.status, 200);
    assert.deepEqual([llamadas[1].url, llamadas[1].cuerpo?.correo, llamadas[1].cuerpo?.motivo, llamadas[1].cuerpo?.nombre],
      ['https://datos.example/api/beta/validaciones', 'tecnico@ejemplo.com', 'Faltan puertos', 'Ana']);
  });
  test('estado devuelve nombre registrado y si es validador', async () => {
    respuestaServidor = { ok: true, registrado: true, nombre: 'Ana López', validador: true, pendientes: [{ ficha: SLUG, decision: 'VALIDAR', nombre: 'Ana' }] };
    const r = await estado({ request: new Request(`${ORIGEN}/api/estado`, { headers: { cookie: await cookie() } }), env });
    assert.deepEqual(await r.json(), { correo: 'tecnico@ejemplo.com', nombre: 'Ana López', validador: true, pendientes: [{ ficha: SLUG, decision: 'VALIDAR', nombre: 'Ana' }] });
  });
  test('si Josue lo quitó de la lista de técnicos, estado cierra la sesión', async () => {
    respuestaServidor = { ok: true, registrado: false };
    const r = await estado({ request: new Request(`${ORIGEN}/api/estado`, { headers: { cookie: await cookie() } }), env });
    assert.equal(r.status, 401);
    assert.match(r.headers.get('set-cookie') ?? '', /Max-Age=0/);
  });
});
