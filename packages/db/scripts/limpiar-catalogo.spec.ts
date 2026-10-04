import { test } from 'node:test';
import { deepStrictEqual } from 'node:assert';
import { seleccionarSobrantes } from './limpiar-catalogo';

test('conserva solo modelos mapeados y categorías/tipos usados por ellos', () => {
  const modelos = [
    { id: 'm1', slug: 'catalogado', nombre: 'Modelo', clasificacionId: 'c1', tipoId: 't1' },
    { id: 'm2', slug: null, nombre: 'Ejemplo', clasificacionId: 'c2', tipoId: 't2' },
  ];
  const entradas = [
    { id: 'c1', nombre: 'Conservar', padreId: null }, { id: 't1', nombre: 'Conservar tipo', padreId: 'c1' },
    { id: 'c2', nombre: 'Eliminar', padreId: null }, { id: 't2', nombre: 'Eliminar tipo', padreId: 'c2' },
  ];
  const plan = seleccionarSobrantes(modelos, entradas, new Set(['catalogado']));
  deepStrictEqual(plan.conservar.map(x => x.id), ['m1']);
  deepStrictEqual(plan.quitar.map(x => x.id), ['m2']);
  deepStrictEqual(plan.tipos.map(x => x.id), ['t2']);
  deepStrictEqual(plan.categorias.map(x => x.id), ['c2']);
});
