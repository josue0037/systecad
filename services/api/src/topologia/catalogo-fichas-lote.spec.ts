import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { EstadoFicha, Role } from '@compuzells/db';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogoFichasService } from './catalogo-fichas.service';

const ficha = JSON.parse(readFileSync(resolve(__dirname, '../../../../packages/db/catalogo/fichas/mppt-40a-voc100-xtra4210n.json'), 'utf8'));
const filas = [
  { id: 'valido', ficha, fichaEstado: EstadoFicha.VALIDADA },
  { id: 'borrador', ficha, fichaEstado: EstadoFicha.BORRADOR },
  { id: 'roto', ficha: { id: 'roto' }, fichaEstado: EstadoFicha.VALIDADA },
];
const usuario = (rol: Role) => ({ id: 'u1', email: 'usuario@example.test', rol });

test('una consulta en lote oculta borradores al técnico y omite fichas inválidas', async () => {
  const findMany = jest.fn(async () => filas);
  const servicio = new CatalogoFichasService({ modeloCatalogoGeneral: { findMany } } as unknown as PrismaService);
  const campo = await servicio.verLote('valido,borrador,roto', usuario(Role.TECNICO_CAMPO));
  expect(findMany).toHaveBeenCalledTimes(1);
  expect(Object.keys(campo)).toEqual(['valido']);
  expect((await servicio.verLote('valido,borrador,roto', usuario(Role.TECNICO_EXPERTO))).borrador?.id).toBe(ficha.id);
});
