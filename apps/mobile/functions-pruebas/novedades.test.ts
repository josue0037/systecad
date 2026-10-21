// Novedades de la beta: node --test functions-pruebas/
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, readFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { test } from 'node:test';
import { compararVersion, leerVersionPublicada, revisarNovedades } from '../src/beta/novedades-formato.ts';

const novedades = JSON.parse(readFileSync(new URL('../src/beta/novedades.json', import.meta.url), 'utf8'));
const una = { version: '0.5.0', fecha: '2026-10-21', titulo: 'Título', resumen: 'Resumen', detalle: [{ tipo: 'nuevo', texto: 'Algo' }] };

test('novedades.json tiene el formato correcto', () => {
  assert.deepEqual(revisarNovedades(novedades), []);
});

test('cada versión necesita título, resumen y al menos un detalle', () => {
  assert.notDeepEqual(revisarNovedades({ versiones: [{ ...una, titulo: '' }] }), []);
  assert.notDeepEqual(revisarNovedades({ versiones: [{ ...una, resumen: ' ' }] }), []);
  assert.notDeepEqual(revisarNovedades({ versiones: [{ ...una, detalle: [] }] }), []);
  assert.notDeepEqual(revisarNovedades({ versiones: [{ ...una, detalle: [{ tipo: 'otro', texto: 'x' }] }] }), []);
  assert.notDeepEqual(revisarNovedades({ versiones: [{ ...una, version: 'v0.5' }] }), []);
  assert.notDeepEqual(revisarNovedades({ versiones: [{ ...una, fecha: '21/10/2026' }] }), []);
  assert.notDeepEqual(revisarNovedades({ versiones: [] }), []);
});

test('la más nueva va primero y no se repite', () => {
  assert.deepEqual(revisarNovedades({ versiones: [{ ...una, version: '0.10.0', fecha: '2026-11-01' }, una] }), []);
  assert.notDeepEqual(revisarNovedades({ versiones: [una, { ...una, version: '0.6.0' }] }), []);
  assert.notDeepEqual(revisarNovedades({ versiones: [una, una] }), []);
});

test('compararVersion ordena por número, no por texto', () => {
  assert.ok(compararVersion('0.10.0', '0.9.9') > 0);
  assert.ok(compararVersion('0.5.0', '0.5.1') < 0);
  assert.equal(compararVersion('1.2.3', '1.2.3'), 0);
});

test('version.json se revisa antes de mostrarlo', () => {
  assert.ok(leerVersionPublicada({ ...una, commit: 'abc1234', formatoSesion: 1 }));
  assert.equal(leerVersionPublicada({ ...una, formatoSesion: 1 }), null);
  assert.equal(leerVersionPublicada({ ...una, commit: 'abc1234' }), null);
  assert.equal(leerVersionPublicada('<html>'), null);
});

test('el build escribe version.json con la versión actual, el commit y el formato de sesión', () => {
  const destino = mkdtempSync(join(tmpdir(), 'version-json-'));
  execFileSync(process.execPath, [new URL('../version-json.mjs', import.meta.url).pathname, destino], { env: { ...process.env, CF_PAGES_COMMIT_SHA: '0123456789abcdef' } });
  const publicada = leerVersionPublicada(JSON.parse(readFileSync(join(destino, 'version.json'), 'utf8')));
  assert.ok(publicada);
  assert.equal(publicada.version, novedades.versiones[0].version);
  assert.equal(publicada.commit, '0123456');
  const formato = Number(/export const FORMATO_SESION = (\d+);/.exec(readFileSync(new URL('../src/beta/sesion.ts', import.meta.url), 'utf8'))![1]);
  assert.equal(publicada.formatoSesion, formato);
});
