import { BadRequestException } from '@nestjs/common';
import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { PrismaService } from '../prisma/prisma.service';
import { CatalogoGeneralService } from './catalogo-general.service';
import { GuardarTopologiaDto } from './topologia.dto';
import { TopologiaService } from './topologia.service';

const fichas = resolve(__dirname, '../../../../packages/db/catalogo/fichas');
const leer = (slug: string) => JSON.parse(readFileSync(resolve(fichas, `${slug}.json`), 'utf8'));

describe('ocupación de puertos al guardar', () => {
  let guardadas: string[] = [];
  const armar = () => {
    const prisma = {
      nodo: { findFirst: jest.fn(async () => ({ id: 'nodo', nombreNodo: 'Norte', latitud: 0, longitud: 0 })) },
      diagramaTopologia: { upsert: jest.fn(async () => ({ id: 'diag_nodo', nombre: 'Norte' })) },
      catalogoTopologia: { createMany: jest.fn(async () => ({ count: 0 })) },
      modeloCatalogoGeneral: { findMany: jest.fn(async () => [
        { id: 'm-hex', ficha: leer('mikrotik-hex-s-rb760igs') },
        { id: 'm-rb', ficha: leer('mikrotik-rb4011igs-rm') },
        { id: 'm-ap', ficha: leer('cambium-epmp-3000') },
      ]) },
      modeloDispositivoTopologia: { findMany: jest.fn(async () => []) },
      conexionTopologia: { findMany: jest.fn(async () => guardadas.map(id => ({ id: `diag_nodo:${id}` }))) },
      $transaction: jest.fn(async () => undefined),
    };
    const servicio = new TopologiaService(prisma as unknown as PrismaService, {} as CatalogoGeneralService);
    return { prisma, servicio };
  };
  const dto: GuardarTopologiaDto = {
    diagram: { name: 'Norte' }, buildings: {}, containers: {}, deviceModels: {},
    devices: { hex: { id: 'hex', modelId: 'm-hex' }, rb: { id: 'rb', modelId: 'm-rb' }, ap: { id: 'ap', modelId: 'm-ap' } },
    connections: {
      c1: { id: 'c1', sourceDeviceId: 'rb', sourcePort: 'eth2', targetDeviceId: 'hex', targetPort: 'eth2' },
      c2: { id: 'c2', sourceDeviceId: 'ap', sourcePort: 'eth0', targetDeviceId: 'hex', targetPort: 'eth2' },
    },
    catalogs: {},
  };

  it('rechaza con 400 un segundo cable nuevo en el mismo RJ45 (QA-01) sin escribir nada', async () => {
    guardadas = ['c1'];
    const { prisma, servicio } = armar();
    await expect(servicio.guardar('nodo', dto)).rejects.toBeInstanceOf(BadRequestException);
    await expect(servicio.guardar('nodo', dto)).rejects.toThrow('ya tiene un cable');
    expect(prisma.$transaction).not.toHaveBeenCalled();
  });

  it('no bloquea el guardado por un duplicado que ya estaba guardado', async () => {
    guardadas = ['c1', 'c2'];
    const { prisma, servicio } = armar();
    await servicio.guardar('nodo', dto).catch(() => undefined);
    expect(prisma.$transaction).toHaveBeenCalled();
  });
});
