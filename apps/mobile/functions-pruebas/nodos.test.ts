// Mis nodos (campo): node --test functions-pruebas/
import assert from 'node:assert/strict';
import { test } from 'node:test';
import { almacenMemoria, armarNodo, estadoNubeInicial, nombreArchivo, nombreSinRepetir, ordenarNodos, renombrarDatos, resumirDatos } from '../src/beta/nodos.ts';

const topologia = (nombre: string, equipos = 2, conexiones = 1) => JSON.stringify({
  formato: 1,
  datos: {
    diagram: { id: 'diagrama', name: nombre, operativeStatus: 'operativo' },
    buildings: {}, containers: {},
    devices: Object.fromEntries(Array.from({ length: equipos }, (_, i) => [`d${i}`, { id: `d${i}` }])),
    connections: Object.fromEntries(Array.from({ length: conexiones }, (_, i) => [`c${i}`, { id: `c${i}` }])),
  },
  listas: {},
});

test('el resumen toma el nombre del diagrama y cuenta equipos y cables', () => {
  assert.deepEqual(resumirDatos(topologia('Torre Totolmajac', 3, 2)), { nombre: 'Torre Totolmajac', equipos: 3, conexiones: 2 });
  assert.deepEqual(resumirDatos('no es json'), { nombre: 'Nodo sin nombre', equipos: 0, conexiones: 0 });
  assert.equal(resumirDatos(topologia('   ')).nombre, 'Nodo sin nombre');
});

test('al volver a guardar se conserva la fecha de creación', () => {
  const primero = armarNodo('n1', topologia('Torre'), new Date('2026-10-27T10:00:00Z'));
  const despues = armarNodo('n1', topologia('Torre', 4), new Date('2026-10-27T12:00:00Z'), primero);
  assert.equal(despues.creado, '2026-10-27T10:00:00.000Z');
  assert.equal(despues.actualizado, '2026-10-27T12:00:00.000Z');
  assert.equal(despues.equipos, 4);
});

test('renombrar cambia el nombre del diagrama, que es el nombre del nodo', () => {
  const datos = renombrarDatos(topologia('Torre'), 'Torre Norte');
  assert.equal(resumirDatos(datos).nombre, 'Torre Norte');
  // un nodo vacío (sin diagrama) recibe uno completo
  const vacio = JSON.parse(renombrarDatos(JSON.stringify({ formato: 1, datos: {}, listas: {} }), 'Caseta'));
  assert.deepEqual(vacio.datos.diagram, { id: 'diagrama', operativeStatus: 'operativo', name: 'Caseta' });
});

test('dos nodos no se llaman igual', () => {
  assert.equal(nombreSinRepetir('Torre', []), 'Torre');
  assert.equal(nombreSinRepetir('Torre', ['torre']), 'Torre (2)');
  assert.equal(nombreSinRepetir('Torre', ['Torre', 'Torre (2)']), 'Torre (3)');
  assert.equal(nombreSinRepetir('  ', []), 'Nodo nuevo');
});

test('nombre del respaldo sin acentos ni espacios', () => {
  assert.equal(nombreArchivo('Torre Totolmajac · Caseta Ñ', new Date(2026, 9, 7)), 'systecad-torre-totolmajac-caseta-n-2026-10-07.json');
});

test('el almacén guarda, lista del más reciente al más viejo y borra', async () => {
  const almacen = almacenMemoria().nodos;
  await almacen.guardar(armarNodo('a', topologia('Antena'), new Date('2026-10-01T00:00:00Z')));
  await almacen.guardar(armarNodo('b', topologia('Bodega'), new Date('2026-10-20T00:00:00Z')));
  const lista = await almacen.listar();
  assert.deepEqual(lista.map(n => n.nombre), ['Bodega', 'Antena']);
  assert.equal('datos' in lista[0], false, 'la lista no carga la topología completa');
  assert.equal((await almacen.leer('a'))?.nombre, 'Antena');
  await almacen.borrar('a');
  assert.equal(await almacen.leer('a'), null);
  assert.deepEqual(ordenarNodos(await almacen.listar()).map(n => n.id), ['b']);
});

test('el estado de nube inicial no tiene versión ni está pendiente', () => {
  // Act
  const estado = estadoNubeInicial('n1', 'carpeta-de-ana');
  // Assert
  assert.deepEqual(estado, {
    id: 'n1', carpeta: 'carpeta-de-ana', version: null, subido: null, subidoDe: null,
    pendiente: false, estado: 'pendiente', intentos: 0, ultimoError: null,
  });
});

test('el almacén de nube devuelve solo los pendientes de la carpeta de la sesión', async () => {
  // Arrange
  const { nube } = almacenMemoria();
  const ana = estadoNubeInicial('a', 'ana');
  const beto = estadoNubeInicial('b', 'beto');
  await nube.guardar({ ...ana, pendiente: true });
  await nube.guardar({ ...beto, pendiente: true });
  await nube.guardar({ ...estadoNubeInicial('c', 'ana'), pendiente: false });
  // Act
  const pendientes = await nube.pendientes('ana');
  // Assert
  assert.deepEqual(pendientes.map(e => e.id), ['a']);
  await nube.borrar('a');
  assert.equal(await nube.leer('a'), null);
});
