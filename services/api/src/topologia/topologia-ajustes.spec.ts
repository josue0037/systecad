import { BadRequestException } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogoGeneralService } from './catalogo-general.service';
import { GuardarTopologiaDto } from './topologia.dto';
import { TopologiaService, validarAjustesInstancia } from './topologia.service';

const ficha = JSON.parse(readFileSync(resolve(__dirname, '../../../../packages/db/catalogo/fichas/mppt-40a-voc100-xtra4210n.json'), 'utf8'));

describe('ajustes de una instancia', () => {
  it('acepta opciones de la ficha y rechaza ids o valores inexistentes', () => {
    expect(validarAjustesInstancia(ficha, { perfilBateria: 'lifepo4' })).toEqual({ perfilBateria: 'lifepo4' });
    expect(() => validarAjustesInstancia(ficha, { perfilBateria: 'litio' })).toThrow('Ajuste no válido para este modelo');
    expect(() => validarAjustesInstancia(ficha, { otro: 'sealed' })).toThrow('Ajuste no válido para este modelo');
  });

  it('devuelve HTTP 400 antes de guardar un perfil inexistente', async () => {
    const prisma = {
      nodo: { findFirst: jest.fn(async () => ({ id: 'nodo', nombreNodo: 'Norte', latitud: 0, longitud: 0 })) },
      diagramaTopologia: { upsert: jest.fn(async () => ({ id: 'diag_nodo', nombre: 'Norte' })) },
      catalogoTopologia: { createMany: jest.fn(async () => ({ count: 0 })) },
      modeloCatalogoGeneral: { findMany: jest.fn(async () => [{ id: 'modelo-xtra', ficha }]) },
      modeloDispositivoTopologia: { findMany: jest.fn(async () => []) },
      $transaction: jest.fn(),
    };
    const servicio = new TopologiaService(prisma as unknown as PrismaService, {} as CatalogoGeneralService);
    const dto: GuardarTopologiaDto = {
      diagram: { name: 'Norte' }, buildings: {}, containers: {}, deviceModels: {},
      devices: { d1: { id: 'd1', modelId: 'modelo-xtra', ajustes: { perfilBateria: 'litio' } } },
      connections: {}, catalogs: {},
    };
    try {
      await servicio.guardar('nodo', dto);
      throw new Error('Se esperaba un error HTTP 400');
    } catch (error) {
      expect(error).toBeInstanceOf(BadRequestException);
      expect((error as BadRequestException).getStatus()).toBe(400);
      expect((error as BadRequestException).message).toBe('Ajuste no válido para este modelo');
    }
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });
});
