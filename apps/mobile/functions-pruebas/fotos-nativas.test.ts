// La app nativa lleva las fotos del catálogo dentro del APK: cada foto del catálogo
// debe estar en src/plataforma/fuenteImagen.native.ts y existir en public/.
import assert from 'node:assert/strict';
import { existsSync, readFileSync } from 'node:fs';
import { test } from 'node:test';

const raiz = new URL('../', import.meta.url);
const catalogo = JSON.parse(readFileSync(new URL('src/beta/catalogo-beta.json', raiz), 'utf8')) as { deviceModels: Record<string, { photo?: string }> | { photo?: string }[] };
const modelos = Array.isArray(catalogo.deviceModels) ? catalogo.deviceModels : Object.values(catalogo.deviceModels);
const mapa = readFileSync(new URL('src/plataforma/fuenteImagen.native.ts', raiz), 'utf8');

test('cada foto del catálogo va empaquetada en la app nativa', () => {
  const fotos = modelos.map(m => m.photo).filter((p): p is string => !!p);
  assert.ok(fotos.length > 0);
  for (const foto of fotos) {
    assert.ok(mapa.includes(`"${foto}": require("../../public${foto}")`), `falta ${foto} en fuenteImagen.native.ts`);
    assert.ok(existsSync(new URL(`public${foto}`, raiz)), `no existe public${foto}`);
  }
});
