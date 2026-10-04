import { BadRequestException } from '@nestjs/common';
import { EnlacesService } from './enlaces.service';
import { PrismaService } from '../prisma/prisma.service';

const actual = { nodoOrigenId: 'origen', nodoDestinoId: 'destino', estadoLegTx: 'ACTIVO', estadoLegRx: 'ACTIVO' };

describe('enlaces: dispositivos borrados lógicamente', () => {
  function setup(deleted: boolean, wrongNode = false) {
    const prisma = {
      dispositivoTopologia: {
        findFirst: jest.fn(async ({ where }) => {
          if (deleted && where.deleted_at === null) return null;
          return { id: where.id, deleted_at: deleted ? new Date() : null, numeroSerie: '123', modelo: { nombre: 'Radio', marca: 'Marca' }, diagrama: { nodoId: wrongNode ? 'otro' : where.id === 'emisor' ? 'origen' : 'destino' } };
        }),
      },
      enlaceInternodo: {
        findFirst: jest.fn(async () => actual),
        create: jest.fn(async ({ data }) => ({ id: 'enlace', ...data })),
        update: jest.fn(async ({ data }) => ({ id: 'enlace', ...data })),
      },
    };
    return { prisma, service: new EnlacesService(prisma as unknown as PrismaService) };
  }

  for (const [field, id] of [['instanciaEmisoraId', 'emisor'], ['instanciaReceptoraId', 'receptor']] as const) {
    for (const action of ['create', 'update'] as const) {
      it(`${action} rechaza ${field} con deleted_at`, async () => {
        const { service, prisma } = setup(true);
        const dto = { nodoOrigenId: 'origen', nodoDestinoId: 'destino', tipoMedio: 'FIBRA_OPTICA' as const, [field]: id };
        const result = action === 'create' ? service.create(dto) : service.update('enlace', dto);
        await expect(result).rejects.toThrow(BadRequestException);
        expect(prisma.enlaceInternodo[action]).not.toHaveBeenCalled();
      });
      it(`${action} acepta ${field} vivo y conserva su etiqueta`, async () => {
        const { service, prisma } = setup(false);
        const dto = { nodoOrigenId: 'origen', nodoDestinoId: 'destino', tipoMedio: 'FIBRA_OPTICA' as const, [field]: id };
        await (action === 'create' ? service.create(dto) : service.update('enlace', dto));
        const data = prisma.enlaceInternodo[action].mock.calls[0][0].data;
        expect(data[field === 'instanciaEmisoraId' ? 'equipoEmisor' : 'equipoReceptor']).toBe('Marca Radio · 123');
        expect(prisma.dispositivoTopologia.findFirst).toHaveBeenCalledTimes(2);
        for (const [query] of prisma.dispositivoTopologia.findFirst.mock.calls) expect(query.where.deleted_at).toBeNull();
      });
    }
  }
  it('mantiene la validación de pertenencia al nodo', async () => {
    const { service } = setup(false, true);
    await expect(service.create({ nodoOrigenId: 'origen', nodoDestinoId: 'destino', tipoMedio: 'FIBRA_OPTICA', instanciaEmisoraId: 'emisor' })).rejects.toThrow('debe pertenecer');
  });
});
