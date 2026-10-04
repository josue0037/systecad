import { BadRequestException, ConflictException, NotFoundException } from '@nestjs/common';
import { Prisma } from '@compuzells/db';
import { EnlacesService } from './enlaces.service';
import { PrismaService } from '../prisma/prisma.service';

const input = { perspectivaNodoId: 'a', nodoRemotoId: 'b', instanciaPropiaId: 'x', instanciaRemotaId: 'y', sentido: 'EMITE', tipoMedio: 'RADIOENLACE_RF' };
const error = (code: string) => new Prisma.PrismaClientKnownRequestError('fixture', { code, clientVersion: '6' });
function setup(existing?: any) {
  const tx = {
    nodo: { count: jest.fn(async () => 2) },
    dispositivoTopologia: { findFirst: jest.fn(async ({ where }) => ({ id: where.id, estado: 'OPERATIVO', numeroSerie: '123', modelo: { nombre: 'Radio', marca: 'Marca' }, diagrama: { nodoId: where.id === 'x' ? 'a' : 'b' } })) },
    enlaceInternodo: {
      findFirst: jest.fn(async () => existing ?? null),
      findMany: jest.fn(async () => []),
      create: jest.fn(async ({ data }) => ({ id: 'flow', ...data })),
      update: jest.fn(async ({ where, data }) => ({ id: where.id, ...data })),
    },
  };
  const prisma = { ...tx, $transaction: jest.fn(async (fn: any, _options?: any) => fn(tx)) };
  const service = new EnlacesService(prisma as unknown as PrismaService);
  return { service, prisma, tx, save: (dto: any) => (service as any).conexionNodo(dto) };
}
describe('conexión desde la perspectiva de un nodo', () => {
  it.each(['EMITE', 'RECIBE'])('normaliza %s a la misma pareja física', async sentido => {
    const { save, tx, prisma } = setup();
    await save(sentido === 'EMITE' ? input : { ...input, sentido, perspectivaNodoId: 'b', nodoRemotoId: 'a', instanciaPropiaId: 'y', instanciaRemotaId: 'x' });
    expect(tx.enlaceInternodo.create).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ nodoOrigenId: 'a', nodoDestinoId: 'b', instanciaEmisoraId: 'x', instanciaReceptoraId: 'y', estadoLegTx: 'ACTIVO', estadoLegRx: 'ACTIVO', estadoEnlace: 'ACTIVO' }) }));
    expect(prisma.$transaction).toHaveBeenCalledWith(expect.any(Function), expect.objectContaining({ isolationLevel: 'Serializable' }));
  });
  it.each(['EMITE', 'RECIBE'])('hace upsert desde %s y conserva RX y valores omitidos', async sentido => {
    const { save, tx } = setup({ id: 'existing', estadoLegRx: 'CAIDO' });
    const dto = sentido === 'EMITE' ? input : { ...input, sentido, perspectivaNodoId: 'b', nodoRemotoId: 'a', instanciaPropiaId: 'y', instanciaRemotaId: 'x' };
    const result = await save({ ...dto, estadoLeg: 'DEGRADADO' });
    expect(result.id).toBe('existing');
    expect(tx.enlaceInternodo.create).not.toHaveBeenCalled();
    const data = tx.enlaceInternodo.update.mock.calls[0][0].data;
    expect(data).toMatchObject({ estadoLegTx: 'DEGRADADO', estadoLegRx: 'CAIDO', estadoEnlace: 'CAIDO' });
    expect(data).not.toHaveProperty('frecuenciaGhz');
  });
  it('rechaza conectar un nodo consigo mismo', async () => {
    await expect(setup().save({ ...input, nodoRemotoId: 'a' })).rejects.toThrow(BadRequestException);
  });
  it('rechaza un nodo inexistente o borrado', async () => {
    const { save, tx } = setup();
    tx.nodo.count.mockResolvedValue(1);
    await expect(save(input)).rejects.toThrow(BadRequestException);
  });
  it('rechaza instancia ajena', async () => {
    await expect(setup().save({ ...input, instanciaPropiaId: 'y' })).rejects.toThrow('debe pertenecer');
  });
  it('rechaza instancia borrada', async () => {
    const { save, tx } = setup();
    tx.dispositivoTopologia.findFirst.mockResolvedValue(null as any);
    await expect(save(input)).rejects.toThrow(BadRequestException);
  });
  it('rechaza instancia retirada', async () => {
    const { save, tx } = setup();
    tx.dispositivoTopologia.findFirst.mockResolvedValue({ estado: 'RETIRADO', diagrama: { nodoId: 'a' } } as any);
    await expect(save(input)).rejects.toThrow(/retirad/i);
  });
  it('conserva ID al cambiar dispositivos de una fila', async () => {
    const { save, tx } = setup();
    tx.enlaceInternodo.findFirst.mockResolvedValueOnce({ id: 'original', estadoLegRx: 'DEGRADADO' });
    const result = await save({ ...input, enlaceId: 'original' });
    expect(result.id).toBe('original');
    expect(tx.enlaceInternodo.create).not.toHaveBeenCalled();
    expect(tx.enlaceInternodo.findFirst.mock.calls[0][0].where).toMatchObject({ id: 'original', deleted_at: null, OR: [{ nodoOrigenId: 'a' }, { nodoDestinoId: 'a' }] });
  });
  it('no fusiona destructivamente una edición con otro flujo existente', async () => {
    const { save, tx } = setup();
    tx.enlaceInternodo.findFirst.mockResolvedValueOnce({ id: 'original', estadoLegRx: 'ACTIVO' }).mockResolvedValueOnce({ id: 'other', estadoLegRx: 'ACTIVO' });
    await expect(save({ ...input, enlaceId: 'original' })).rejects.toThrow(ConflictException);
    expect(tx.enlaceInternodo.update).not.toHaveBeenCalled();
  });
  it('edición ausente o ajena es 404', async () => {
    await expect(setup().save({ ...input, enlaceId: 'missing' })).rejects.toThrow(NotFoundException);
  });
  it.each([['P2003', BadRequestException], ['P2025', NotFoundException]] as const)('traduce %s', async (code, exception) => {
    const { save, tx } = setup();
    tx.enlaceInternodo.create.mockRejectedValue(error(code));
    await expect(save(input)).rejects.toThrow(exception);
  });
  it('reintenta conflictos de serialización', async () => {
    const { save, prisma } = setup();
    prisma.$transaction.mockRejectedValueOnce(error('P2034'));
    await save(input);
    expect(prisma.$transaction).toHaveBeenCalledTimes(2);
  });
  it('limita los reintentos con un conflicto legible', async () => {
    const { save, prisma } = setup();
    prisma.$transaction.mockRejectedValue(error('P2034'));
    await expect(save(input)).rejects.toThrow(ConflictException);
    expect(prisma.$transaction).toHaveBeenCalledTimes(3);
  });
  it('filtra los dos extremos del nodo sin incluir borrados', async () => {
    const { service, tx } = setup();
    await (service.findAll as any)('a');
    expect(tx.enlaceInternodo.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { deleted_at: null, OR: [{ nodoOrigenId: 'a' }, { nodoDestinoId: 'a' }] } }));
  });
  it.each(['create', 'update'] as const)('%s legacy rechaza dispositivos retirados', async action => {
    const { service, tx } = setup({ nodoOrigenId: 'a', nodoDestinoId: 'b', estadoLegTx: 'ACTIVO', estadoLegRx: 'ACTIVO' });
    tx.dispositivoTopologia.findFirst.mockResolvedValue({ estado: 'RETIRADO', diagrama: { nodoId: 'a' } } as any);
    const dto = { nodoOrigenId: 'a', nodoDestinoId: 'b', instanciaEmisoraId: 'x', tipoMedio: 'RADIOENLACE_RF' as const };
    await expect(action === 'create' ? service.create(dto) : service.update('existing', dto)).rejects.toThrow(/retirad/i);
  });
});


describe('conexión: campos opcionales y límites', () => {
  it('guarda métricas incluyendo cero sin ignorarlas', async () => {
    const { save, tx } = setup();
    const metrics = { frecuenciaGhz: 5.8, distanciaKm: 0, gananciaTxDb: 21, gananciaRxDb: 20, perdidaDb: 0 };
    await save({ ...input, ...metrics });
    expect(tx.enlaceInternodo.create.mock.calls[0][0].data).toMatchObject(metrics);
  });
  it('no oculta errores desconocidos ni reintenta validación', async () => {
    const { save, prisma } = setup();
    const unexpected = new Error('unexpected');
    prisma.$transaction.mockRejectedValue(unexpected);
    await expect(save(input)).rejects.toBe(unexpected);
    expect(prisma.$transaction).toHaveBeenCalledTimes(1);
  });
  it('update legacy revalida la instancia conservada al cambiar de nodo', async () => {
    const { service, tx } = setup({ nodoOrigenId: 'a', nodoDestinoId: 'b', instanciaEmisoraId: 'x', estadoLegTx: 'ACTIVO', estadoLegRx: 'ACTIVO' });
    await expect(service.update('old', { nodoOrigenId: 'c' })).rejects.toThrow('debe pertenecer');
    expect(tx.enlaceInternodo.update).not.toHaveBeenCalled();
  });
  it('omite el filtro cuando no se indica nodo', async () => {
    const { service, tx } = setup();
    await service.findAll();
    expect(tx.enlaceInternodo.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { deleted_at: null } }));
  });
  it('mantiene el borrado lógico y su 404', async () => {
    const { service, tx } = setup({ id: 'old' });
    expect(await service.remove('old')).toEqual({ eliminado: true });
    expect(tx.enlaceInternodo.update).toHaveBeenCalledWith({ where: { id: 'old' }, data: { deleted_at: expect.any(Date) } });
    tx.enlaceInternodo.findFirst.mockResolvedValue(null);
    await expect(service.remove('absent')).rejects.toThrow(NotFoundException);
  });
});
