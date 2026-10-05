import { EnlacesService } from './enlaces.service';
import { PrismaService } from '../prisma/prisma.service';

function ficha(id: string, protocolo: string, modo: 'AP' | 'SM') {
  return {
    id, modelo: id, sigla: id, vista: 'radio-cpe', rol: 'radio',
    fidelidad: { fuente: 'prueba' }, frente: { pantalla: false, leds: [], botones: [] },
    puertos: [], estados: [],
    rf: { protocolo, modo, frecuenciaMHz: [5000, 5900], antena: 'integrada' },
  };
}

function instancia(id: string, nodoId: string, modelo: ReturnType<typeof ficha>) {
  return { id, numeroSerie: id, diagrama: { nodoId },
    modelo: { nombre: modelo.modelo, marca: null, catalogoGeneral: { ficha: modelo } } };
}

const emisor = instancia('emisor', 'origen', ficha('ap', 'ePMP', 'AP'));
const receptor = instancia('receptor', 'destino', ficha('sm', 'airMAX', 'SM'));
const enlace = {
  id: 'enlace', nodoOrigenId: 'origen', nodoDestinoId: 'destino', tipoMedio: 'RADIOENLACE_RF',
  estadoLegTx: 'ACTIVO', estadoLegRx: 'ACTIVO', instanciaEmisora: emisor, instanciaReceptora: receptor,
};

describe('validación RF en respuestas de enlaces', () => {
  const prisma = {
    dispositivoTopologia: { findFirst: jest.fn(async ({ where }) => where.id === 'emisor' ? emisor : receptor) },
    enlaceInternodo: {
      create: jest.fn(async () => enlace),
      findMany: jest.fn(async () => [enlace]),
      findFirst: jest.fn(async () => enlace),
    },
  };
  const service = new EnlacesService(prisma as unknown as PrismaService);

  it('devuelve hallazgos RF al crear sin exponer la ficha completa', async () => {
    const creado = await service.create({ nodoOrigenId: 'origen', nodoDestinoId: 'destino',
      tipoMedio: 'RADIOENLACE_RF', instanciaEmisoraId: 'emisor', instanciaReceptoraId: 'receptor' });
    expect(creado.validacionRf).toMatchObject({ nivel: 'AVISO', hallazgos: [{ codigo: 'RF_PROTOCOLO' }] });
    expect(creado.instanciaEmisora?.modelo).not.toHaveProperty('catalogoGeneral');
    expect(creado.instanciaReceptora?.modelo).not.toHaveProperty('catalogoGeneral');
  });

  it('devuelve el mismo diagnóstico al listar y consultar el enlace', async () => {
    const lista = await service.findAll();
    const uno = await service.findOne('enlace');
    expect(lista[0].validacionRf?.hallazgos.map(h => h.codigo)).toContain('RF_PROTOCOLO');
    expect(uno.validacionRf?.hallazgos.map(h => h.codigo)).toContain('RF_PROTOCOLO');
  });

  it('omite la validación RF para un enlace de fibra', async () => {
    prisma.enlaceInternodo.findFirst.mockResolvedValueOnce({ ...enlace, tipoMedio: 'FIBRA_OPTICA' });
    expect((await service.findOne('enlace')).validacionRf).toBeNull();
  });
});
