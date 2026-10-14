import { test } from 'node:test';
import { deepStrictEqual, ok, strictEqual } from 'node:assert';
import { aplicarValidaciones, cuerpoPr, type Validacion } from './aplicar-validaciones';

const base = { fila: 2, fecha: '2026-10-14T10:00:00.000Z', nombre: 'Ana', correo: 'ana@ejemplo.com', ficha: 'a', decision: 'VALIDAR', motivo: '' };

test('valida, rechaza con motivo y gana la decisión más reciente', () => {
  const validaciones: Validacion[] = [
    { ...base, fila: 3, fecha: '2026-10-14T12:00:00.000Z', decision: 'RECHAZAR', motivo: 'Faltan puertos' },
    base,
    { ...base, fila: 4, ficha: 'b' },
    { ...base, fila: 5, ficha: 'no-existe' },
  ];
  const r = aplicarValidaciones({ a: { estado: 'EN_REVISION' }, b: { estado: 'EN_REVISION' } }, validaciones);
  deepStrictEqual(r.estados, {
    a: { estado: 'RECHAZADA', validadoPor: 'Ana', fecha: '2026-10-14', motivo: 'Faltan puertos' },
    b: { estado: 'VALIDADA', validadoPor: 'Ana', fecha: '2026-10-14' },
  });
  deepStrictEqual(r.aplicadas.map(v => v.fila), [2, 4, 3]);
  deepStrictEqual(r.ignoradas.map(i => i.validacion.fila), [5]);
});

test('el cuerpo del PR no deja que un nombre rompa la tabla ni meta HTML', () => {
  const texto = cuerpoPr([{ ...base, nombre: 'Ana | <img src=x>\n# título' }], []);
  ok(!texto.includes('<img'));
  strictEqual(texto.split('\n').filter(l => l.startsWith('| `a`')).length, 1);
});
