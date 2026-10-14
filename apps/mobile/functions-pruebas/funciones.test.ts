// Pruebas de las funciones de la beta: node --test functions-pruebas/
import assert from 'node:assert/strict';
import { beforeEach, describe, test } from 'node:test';
import { olvidarLlaves, verificarAccess } from '../functions/_lib/access.ts';
import { celda, leerFeedback, leerValidacion } from '../functions/_lib/entrada.ts';
import { onRequestPost as feedback } from '../functions/api/feedback.ts';
import { onRequestPost as validacion } from '../functions/api/validacion.ts';
import { onRequestGet as estado } from '../functions/api/estado.ts';

const EQUIPO = 'prueba.cloudflareaccess.com';
const AUD = 'aud-beta';
const SLUG = 'bateria-agm-12v-100ah-pl100d12v2';

const b64 = (datos: Uint8Array | string) => Buffer.from(datos).toString('base64url');
const par = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const otro = await crypto.subtle.generateKey({ name: 'RSASSA-PKCS1-v1_5', modulusLength: 2048, publicExponent: new Uint8Array([1, 0, 1]), hash: 'SHA-256' }, true, ['sign', 'verify']);
const jwk = await crypto.subtle.exportKey('jwk', par.publicKey);

async function firmar(reclamos: Record<string, unknown>, llave = par.privateKey, cabecera: Record<string, unknown> = { alg: 'RS256', kid: 'k1' }) {
  const cuerpo = `${b64(JSON.stringify(cabecera))}.${b64(JSON.stringify(reclamos))}`;
  const firma = new Uint8Array(await crypto.subtle.sign('RSASSA-PKCS1-v1_5', llave, new TextEncoder().encode(cuerpo)));
  return `${cuerpo}.${b64(firma)}`;
}
const ahora = Date.now();
const validos = (extra: Record<string, unknown> = {}) => ({ aud: [AUD], iss: `https://${EQUIPO}`, email: 'Tecnico@Ejemplo.com', exp: ahora / 1000 + 600, ...extra });

const llamadas: { url: string; cuerpo?: Record<string, unknown> }[] = [];
let respuestaHoja: Record<string, unknown> = { ok: true };
let turnstileOk = true;
globalThis.fetch = (async (entrada: RequestInfo | URL, init?: RequestInit) => {
  const url = String(entrada);
  if (url.endsWith('/cdn-cgi/access/certs')) return Response.json({ keys: [{ ...jwk, kid: 'k1' }] });
  if (url.includes('turnstile')) return Response.json({ success: turnstileOk });
  llamadas.push({ url, cuerpo: JSON.parse(String(init?.body)) });
  return Response.json(respuestaHoja);
}) as typeof fetch;

const env = { ACCESS_TEAM_DOMAIN: EQUIPO, ACCESS_AUD: AUD, HOJA_URL: 'https://hoja.example/exec', HOJA_CLAVE: 'secreta', TURNSTILE_SECRET: 'ts' };
async function peticion(cuerpo: unknown, token?: string, extra: Record<string, string> = {}) {
  return new Request('https://systecad.yskrow.com/api/x', {
    method: 'POST',
    headers: { 'content-type': 'application/json', ...(token ? { 'cf-access-jwt-assertion': token } : {}), ...extra },
    body: typeof cuerpo === 'string' ? cuerpo : JSON.stringify(cuerpo),
  });
}
const feedbackValido = { tipo: 'error', texto: 'No conecta', turnstile: 'tok', version: '0.1.0' };

beforeEach(() => { olvidarLlaves(); llamadas.length = 0; respuestaHoja = { ok: true }; turnstileOk = true; });

describe('token de Access', () => {
  test('acepta un token firmado y devuelve el correo en minúsculas', async () => {
    assert.equal(await verificarAccess(await firmar(validos()), EQUIPO, AUD), 'tecnico@ejemplo.com');
  });
  test('rechaza firma de otra llave, aud o emisor distintos, vencido, sin correo y alg none', async () => {
    const casos = [
      await firmar(validos(), otro.privateKey),
      await firmar(validos({ aud: ['otra'] })),
      await firmar(validos({ iss: 'https://otro.cloudflareaccess.com' })),
      await firmar(validos({ exp: ahora / 1000 - 1 })),
      await firmar(validos({ email: undefined })),
      await firmar(validos(), par.privateKey, { alg: 'none', kid: 'k1' }),
      await firmar(validos(), par.privateKey, { alg: 'RS256', kid: 'desconocida' }),
      'basura', '',
    ];
    for (const token of casos) await assert.rejects(verificarAccess(token, EQUIPO, AUD));
  });
  test('un token con el correo cambiado a mano ya no pasa la firma', async () => {
    const [c, , f] = (await firmar(validos())).split('.');
    const alterado = `${c}.${b64(JSON.stringify(validos({ email: 'josue@ejemplo.com' })))}.${f}`;
    await assert.rejects(verificarAccess(alterado, EQUIPO, AUD));
  });
});

describe('entrada', () => {
  test('feedback: tipos cerrados, largos máximos y ficha del catálogo', () => {
    assert.equal(leerFeedback(feedbackValido).texto, 'No conecta');
    assert.throws(() => leerFeedback({ ...feedbackValido, tipo: 'admin' }));
    assert.throws(() => leerFeedback({ ...feedbackValido, texto: 'x'.repeat(2001) }));
    assert.throws(() => leerFeedback({ ...feedbackValido, ficha: '../../etc' }));
    assert.throws(() => leerFeedback({ ...feedbackValido, texto: 42 }));
  });
  test('validación: solo fichas en revisión y rechazo con motivo', () => {
    assert.equal(leerValidacion({ ficha: SLUG, decision: 'VALIDAR' }).decision, 'VALIDAR');
    assert.throws(() => leerValidacion({ ficha: SLUG, decision: 'RECHAZAR' }));
    assert.throws(() => leerValidacion({ ficha: SLUG, decision: 'ADMIN' }));
  });
  test('celda: nada se guarda como fórmula', () => {
    assert.equal(celda('=HYPERLINK("http://x")'), `'=HYPERLINK("http://x")`);
    for (const v of ['+1', '-1', '@a', '\tx']) assert.ok(celda(v).startsWith("'"));
    assert.equal(celda('<script>alert(1)</script>'), '<script>alert(1)</script>');
  });
});

describe('/api/feedback', () => {
  test('quién lo manda sale del token: correo y nombre del cuerpo se ignoran', async () => {
    const r = await feedback({ request: await peticion({ ...feedbackValido, correo: 'josue@ejemplo.com', nombre: 'Josue' }, await firmar(validos())), env });
    assert.equal(r.status, 200);
    assert.equal(llamadas.length, 1);
    assert.equal(llamadas[0].cuerpo?.correo, 'tecnico@ejemplo.com');
    assert.equal(llamadas[0].cuerpo?.clave, 'secreta');
    assert.equal(llamadas[0].cuerpo?.nombre, undefined);
  });
  test('sin sesión 401, sin Turnstile 403, cuerpo grande 413, no JSON 400', async () => {
    const token = await firmar(validos());
    assert.equal((await feedback({ request: await peticion(feedbackValido), env })).status, 401);
    turnstileOk = false;
    assert.equal((await feedback({ request: await peticion(feedbackValido, token), env })).status, 403);
    turnstileOk = true;
    assert.equal((await feedback({ request: await peticion({ ...feedbackValido, texto: 'x'.repeat(70000) }, token), env })).status, 413);
    assert.equal((await feedback({ request: await peticion('hola', token, { 'content-type': 'text/plain' }), env })).status, 400);
    assert.equal(llamadas.length, 0);
  });
  test('sin configuración responde 500 sin detalles y no guarda', async () => {
    const r = await feedback({ request: await peticion(feedbackValido, await firmar(validos())), env: { ...env, TURNSTILE_SECRET: undefined } });
    assert.equal(r.status, 500);
    assert.doesNotMatch(await r.text(), /TURNSTILE/);
  });
  test('el límite diario de la hoja llega como 429', async () => {
    respuestaHoja = { ok: false, codigo: 'LIMITE', error: 'Llegaste al límite de 20 envíos por día.' };
    assert.equal((await feedback({ request: await peticion(feedbackValido, await firmar(validos())), env })).status, 429);
  });
});

describe('/api/validacion y /api/estado', () => {
  test('quien no está en Validadores recibe 403', async () => {
    respuestaHoja = { ok: false, codigo: 'SIN_PERMISO' };
    const r = await validacion({ request: await peticion({ ficha: SLUG, decision: 'VALIDAR' }, await firmar(validos())), env });
    assert.equal(r.status, 403);
  });
  test('un validador registra la decisión con su correo verificado', async () => {
    const r = await validacion({ request: await peticion({ nombre: 'Josue', ficha: SLUG, decision: 'RECHAZAR', motivo: 'Faltan puertos' }, await firmar(validos())), env });
    assert.equal(r.status, 200);
    assert.deepEqual([llamadas[0].cuerpo?.accion, llamadas[0].cuerpo?.correo, llamadas[0].cuerpo?.motivo, llamadas[0].cuerpo?.nombre], ['validacion', 'tecnico@ejemplo.com', 'Faltan puertos', undefined]);
  });
  test('estado devuelve el correo y si es validador', async () => {
    respuestaHoja = { ok: true, nombre: 'Ana López', validador: true, pendientes: [{ ficha: SLUG, decision: 'VALIDAR', nombre: 'Ana' }] };
    const token = await firmar(validos());
    const r = await estado({ request: new Request('https://systecad.yskrow.com/api/estado', { headers: { 'cf-access-jwt-assertion': token } }), env });
    assert.deepEqual(await r.json(), { correo: 'tecnico@ejemplo.com', nombre: 'Ana López', validador: true, pendientes: [{ ficha: SLUG, decision: 'VALIDAR', nombre: 'Ana' }] });
  });
});
