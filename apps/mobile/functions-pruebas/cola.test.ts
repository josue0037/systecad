// Cola sin internet: node --test functions-pruebas/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { conNuevo, decidir, textoCambio, textoEstado, versionDe, type EnvioPendiente } from '../src/beta/cola.ts';

const aviso = (version: number, extra: Partial<EnvioPendiente> = {}): EnvioPendiente => ({
  id: `a${version}`, tipo: 'aviso', nodo: 'n1', nombreNodo: 'Torre Totolmajac', creado: '2026-12-14T10:00:00Z', estado: 'esperando',
  cuerpo: { version, tipo: 'reporte', motivo: 'roto', texto: 'Cable pelado en la base', fotos: ['data:image/png;base64,AA'] }, ...extra,
} as EnvioPendiente);
const propuesta = (base: number, borradorId = 'b1', id = 'p1'): EnvioPendiente => ({
  id, tipo: 'propuesta', nodo: 'n1', nombreNodo: 'Torre Totolmajac', creado: '2026-12-14T10:00:00Z', estado: 'esperando', borradorId,
  cuerpo: { base, datos: '{}', texto: 'Cambié el switch', fotos: [] },
});

test('se manda solo si el nodo sigue en la misma versión', () => {
  assert.equal(decidir(aviso(4), 4), 'mandar');
  assert.equal(decidir(aviso(4), 5), 'preguntar');
  assert.equal(decidir(propuesta(3), 3), 'mandar');
  assert.equal(decidir(propuesta(3), 4), 'preguntar');
});

test('"mandar así" manda aunque el nodo haya cambiado', () => {
  assert.equal(decidir(aviso(4), 6, true), 'mandar');
});

test('el aviso dice de qué versión a cuál cambió y qué se puede hacer', () => {
  const t = textoCambio({ ...aviso(4), estado: 'cambio', versionActual: 6 });
  assert.match(t, /Torre Totolmajac pasó de la versión 4 a la 6/);
  assert.match(t, /mandarlo así/);
  assert.match(t, /cambiarlo antes de enviar/);
  assert.match(textoCambio({ ...propuesta(2), estado: 'cambio', versionActual: 3 }), /el validador la junta/);
  assert.equal(versionDe(propuesta(2)), 2);
  assert.match(textoEstado({ ...aviso(1), estado: 'sesion' }), /vuelve a entrar/);
});

test('una solicitud nueva del mismo borrador reemplaza a la anterior; los reportes se suman', () => {
  let cola = conNuevo([], propuesta(2, 'b1', 'p1'));
  cola = conNuevo(cola, aviso(2));
  cola = conNuevo(cola, propuesta(2, 'b1', 'p2'));
  cola = conNuevo(cola, propuesta(2, 'b2', 'p3'));
  assert.deepEqual(cola.map(e => e.id), ['a2', 'p2', 'p3']);
});
