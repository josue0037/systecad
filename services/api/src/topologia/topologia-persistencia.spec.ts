import { PrismaService } from '../prisma/prisma.service';
import { CatalogoGeneralService } from './catalogo-general.service';
import { GuardarTopologiaDto } from './topologia.dto';
import { TopologiaService } from './topologia.service';

const dto = (): GuardarTopologiaDto => ({
  diagram: { name: 'Prueba' },
  buildings: { b: { id: 'b', name: 'Edificio', x: 0, y: 0 } },
  containers: { c: { id: 'c', name: 'Gabinete', buildingId: 'b', typeId: 'ct_gabinete', x: 0, y: 0 } },
  deviceModels: {},
  devices: {
    a: { id: 'a', modelId: 'm', buildingId: 'b', x: 0, y: 0 },
    z: { id: 'z', modelId: 'm', containerId: 'c', x: 0, y: 0 },
  },
  connections: { cable: { id: 'cable', sourceDeviceId: 'a', targetDeviceId: 'z', cableTypeId: 'cable_energia' } },
  catalogs: {},
});

function armar() {
  const tx = {
    diagramaTopologia: { update: jest.fn() },
    catalogoTopologia: { upsert: jest.fn(), deleteMany: jest.fn() },
    edificioTopologia: { upsert: jest.fn(), updateMany: jest.fn() },
    contenedorTopologia: { upsert: jest.fn(), updateMany: jest.fn() },
    modeloDispositivoTopologia: { upsert: jest.fn() },
    dispositivoTopologia: { upsert: jest.fn(), findMany: jest.fn(async () => [{ id: 'diag_n:a' }]), updateMany: jest.fn() },
    conexionTopologia: { upsert: jest.fn(), updateMany: jest.fn() },
  };
  const prisma = {
    nodo: { findFirst: jest.fn(async () => ({ id: 'n', nombreNodo: 'Prueba', latitud: 0, longitud: 0 })) },
    diagramaTopologia: { upsert: jest.fn(async () => ({ id: 'diag_n', nombre: 'Prueba' })) },
    catalogoTopologia: { createMany: jest.fn() },
    modeloCatalogoGeneral: { findMany: jest.fn(async () => [{ id: 'm', ficha: null }]) },
    modeloDispositivoTopologia: { findMany: jest.fn(async () => []) },
    conexionTopologia: { findMany: jest.fn(async () => []) },
    $transaction: jest.fn(async (fn: (client: typeof tx) => Promise<void>) => fn(tx)),
  };
  const servicio = new TopologiaService(prisma as unknown as PrismaService, {} as CatalogoGeneralService);
  jest.spyOn(servicio, 'obtener').mockResolvedValue({} as never);
  return { servicio, tx };
}

describe('persistencia de la topología', () => {
  it('el tablero consulta únicamente dispositivos y nodos activos', async () => {
    const findMany = jest.fn(async () => []);
    const servicio = new TopologiaService({ dispositivoTopologia: { findMany } } as unknown as PrismaService, {} as CatalogoGeneralService);
    expect(await servicio.dispositivos()).toEqual([]);
    expect(findMany).toHaveBeenCalledWith(expect.objectContaining({
      where: { deleted_at: null, diagrama: { nodo: { deleted_at: null } } },
    }));
  });

  it('reactiva edificio, contenedor, equipo y cable al deshacer un borrado', async () => {
    const { servicio, tx } = armar();
    await servicio.guardar('n', dto());
    for (const upsert of [tx.edificioTopologia.upsert, tx.contenedorTopologia.upsert,
      tx.dispositivoTopologia.upsert, tx.conexionTopologia.upsert]) {
      expect(upsert).toHaveBeenCalled();
      expect(upsert.mock.calls[0][0].update).toMatchObject({ deleted_at: null });
    }
  });

  it('elimina en cascada los cables de un equipo borrado aunque el cliente no los enumere', async () => {
    const { servicio, tx } = armar();
    const entrada = dto();
    entrada.removed = { devices: ['a'] };
    delete entrada.devices.a;
    delete entrada.connections.cable;
    await servicio.guardar('n', entrada);
    expect(tx.conexionTopologia.updateMany).toHaveBeenCalledWith(expect.objectContaining({
      where: expect.objectContaining({ OR: expect.arrayContaining([
        expect.objectContaining({ dispositivoOrigenId: { in: ['diag_n:a'] } }),
      ]) }),
    }));
  });

  it('descarta un cable con extremo inválido y avisa sin rechazar el resto del lote', async () => {
    const { servicio, tx } = armar();
    const entrada = dto();
    entrada.connections.cable.targetDeviceId = 'desaparecido';
    const respuesta = await servicio.guardar('n', entrada);
    expect(tx.conexionTopologia.upsert).not.toHaveBeenCalled();
    expect(respuesta).toMatchObject({ cablesDescartados: ['cable'] });
  });

  it('no entrega al cliente cables con un extremo borrado', async () => {
    const prisma = {
      nodo: { findFirst: jest.fn(async () => ({ id: 'n', nombreNodo: 'Prueba', latitud: 0, longitud: 0 })) },
      diagramaTopologia: {
        upsert: jest.fn(async () => ({ id: 'diag_n', nombre: 'Prueba' })),
        findUniqueOrThrow: jest.fn(async () => ({ id: 'diag_n', nombre: 'Prueba', estadoOperativo: 'OPERATIVO',
          edificios: [], contenedores: [], modelos: [], catalogos: [],
          dispositivos: [{ id: 'diag_n:a', estado: 'OPERATIVO' }, { id: 'diag_n:z', estado: 'OPERATIVO' }],
          conexiones: [
            { id: 'diag_n:bueno', dispositivoOrigenId: 'diag_n:a', dispositivoDestinoId: 'diag_n:z' },
            { id: 'diag_n:roto', dispositivoOrigenId: 'diag_n:a', dispositivoDestinoId: 'diag_n:borrado' },
          ] })),
      },
      catalogoTopologia: { createMany: jest.fn() },
    };
    const catalogo = { obtener: jest.fn(async () => ({ deviceModels: [], classifications: [], deviceTypesByClassification: {} })) };
    const servicio = new TopologiaService(prisma as unknown as PrismaService, catalogo as unknown as CatalogoGeneralService);
    const respuesta = await servicio.obtener('n');
    expect(Object.keys(respuesta.connections)).toEqual(['bueno']);
  });
});
