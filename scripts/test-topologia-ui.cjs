const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('../node_modules/typescript');
const { createRequire } = require('node:module');
const path = require('node:path');
const file = path.resolve(__dirname, '../apps/mobile/src/topology-app/store/uiStore.ts');
const source = ts.transpileModule(fs.readFileSync(file, 'utf8'), { compilerOptions: { module: ts.ModuleKind.CommonJS } }).outputText;
const localRequire = createRequire(file);
const values = new Map();
const localStorage = { getItem: key => values.get(key) ?? null, setItem: (key, value) => values.set(key, value), removeItem: key => values.delete(key) };
function load() {
  const exports = {};
  vm.runInNewContext(source, { exports, localStorage, require: id => id === 'react-native' ? { Platform: { OS: 'web' } } : localRequire(id) });
  return exports.useUiStore;
}
assert.equal(load().getState().guideSeen, false);
load().getState().dismissGuide();
assert.equal(load().getState().guideSeen, true, 'La preferencia debe sobrevivir una nueva carga del módulo');
assert.equal(values.size, 1);
assert.deepEqual(JSON.parse([...values.values()][0]).state, { guideSeen: true });
console.log('PASS: guía nueva, descarte persistido, recarga y solo guideSeen almacenado');
