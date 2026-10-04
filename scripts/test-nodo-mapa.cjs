const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const ts = require('typescript');
const source = ts.transpileModule(fs.readFileSync('apps/mobile/src/components/NodoMapa.tsx', 'utf8'), {
  compilerOptions: { module: ts.ModuleKind.CommonJS, jsx: ts.JsxEmit.React },
}).outputText;
function renderLinks(links) {
  const sources = {};
  const layers = [];
  const effects = [];
  const map = { getSource: id => sources[id], addSource: (id, value) => { sources[id] = value; }, addLayer: layer => layers.push(layer), on() {} };
  const refs = [null, map, [], links, null, null];
  const react = { useRef: () => ({ current: refs.shift() }), useState: () => [true, () => {}], useEffect: effect => effects.push(effect), createElement: () => null };
  const exports = {};
  vm.runInNewContext(source, { exports, console, require: name => {
    if (name === 'react') return { ...react, default: react };
    if (name === 'react-native') return { Platform: { OS: 'web' } };
    if (name === '../theme') return { colors: {}, estadoColor: { ACTIVO: 'green', FALLA: 'red' } };
    if (name === './EnlaceOverlay') return { nombreDispositivoEnlace: () => '' };
    throw new Error(`Unexpected import: ${name}`);
  } });
  exports.NodoMapa({ nodos: [a, b], enlaces: links });
  effects[1]();
  return { features: JSON.parse(JSON.stringify(sources.enlaces.data.features)), layers };
}
const a = { id: 'a', nombreNodo: 'Torre A', latitud: 19.43, longitud: -99.13 };
const b = { id: 'b', nombreNodo: 'Torre B', latitud: 19.44, longitud: -99.14 };
const tx = { id: 'ab', nodoOrigen: a, nodoDestino: b, estadoLegTx: 'ACTIVO', estadoLegRx: 'FALLA' };
const reverse = { id: 'ba', nodoOrigen: b, nodoDestino: a, estadoLegTx: 'FALLA', estadoLegRx: 'ACTIVO' };
assert.equal(renderLinks([]).features.length, 0);
const single = renderLinks([tx]);
assert.equal(single.features.length, 1, 'El estado RX legacy no inventa otro flujo');
assert.equal(single.features[0].properties.color, 'green');
assert.equal(single.features[0].properties.mal, false);
const pair = renderLinks([tx, reverse]);
assert.equal(pair.features.length, 2, 'Dos registros opuestos son dos flujos');
assert.deepEqual(pair.features[1].geometry.coordinates[0], [b.longitud, b.latitud]);
assert.deepEqual(pair.features[1].geometry.coordinates.at(-1), [a.longitud, a.latitud]);
assert.equal(pair.features[1].properties.color, 'red');
assert.equal(pair.features[1].properties.mal, true);
assert.notDeepEqual(pair.features[0].geometry.coordinates[16], pair.features[1].geometry.coordinates[16]);
assert.deepEqual(Array.from(pair.layers.find(layer => layer.id === 'enlaces-tx-mal').paint['line-dasharray']), [2, 2]);
assert.equal(renderLinks([{ ...tx, nodoDestino: { id: 'missing' } }]).features.length, 0);
assert.equal(renderLinks([{ ...tx, nodoOrigen: null }]).features.length, 0);
console.log('PASS: un arco por registro, estados TX independientes de RX, sentidos opuestos separados, vacíos y extremos ausentes');
