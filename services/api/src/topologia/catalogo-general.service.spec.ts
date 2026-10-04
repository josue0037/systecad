import { BadRequestException, ConflictException } from '@nestjs/common';
import { CatalogoGeneralService, modelKey, validatePhoto } from './catalogo-general.service';

describe('Catálogo general', () => {
  const input = { name: 'Router', brand: 'Acme', model: 'X1', classificationId: 'c', typeId: 't' };
  const db = { entradaCatalogoGeneral: { findUnique: jest.fn() }, modeloCatalogoGeneral: { create: jest.fn(), update: jest.fn() } };
  let service: CatalogoGeneralService;
  beforeEach(() => { jest.resetAllMocks(); db.entradaCatalogoGeneral.findUnique.mockResolvedValue({ id: 't', padreId: 'c' }); service = new CatalogoGeneralService(db as any); });
  it('identifica el mismo fabricante y modelo aunque cambien mayúsculas, espacios o nombre', () => {
    expect(modelKey(input)).toBe(modelKey({ name: 'Otro nombre', brand: ' ACME ', model: 'x1 ' }));
    expect(modelKey({ name: ' A   B ' })).toBe(modelKey({ name: 'a b' }));
    expect(modelKey(input)).not.toBe(modelKey({ ...input, model: 'X2' }));
  });
  it('rechaza categorías y tipos incompatibles sin escribir', async () => {
    await expect(service.guardarModelo({ ...input, classificationId: 'otra' })).rejects.toBeInstanceOf(BadRequestException);
    expect(db.modeloCatalogoGeneral.create).not.toHaveBeenCalled();
  });
  it.each(['javascript:alert(1)', 'file:///manual.pdf', 'sin-url'])('rechaza URL de manual %s', async manualUrl => {
    await expect(service.guardarModelo({ ...input, manualUrl })).rejects.toBeInstanceOf(BadRequestException);
  });
  it('limpia los campos opcionales y conserva la identidad al editar', async () => {
    db.modeloCatalogoGeneral.update.mockImplementation(({data}) => ({ id: 'm', ...data }));
    const saved = await service.guardarModelo({ ...input, name: '  Router nuevo ', icon: '', photo: '', manualUrl: '' }, 'm');
    expect(saved?.name).toBe('Router nuevo');
    expect(db.modeloCatalogoGeneral.update).toHaveBeenCalledWith(expect.objectContaining({ data: expect.objectContaining({ foto: null, icono: null, urlManual: null }) }));
  });
  it('convierte la restricción única de la BD en un conflicto legible', async () => {
    db.modeloCatalogoGeneral.create.mockRejectedValue({ code: 'P2002' });
    await expect(service.guardarModelo(input)).rejects.toBeInstanceOf(ConflictException);
  });
  it('asigna slug estable al crear un modelo manual para su ficha', async () => {
    db.modeloCatalogoGeneral.create.mockImplementation(({ data }) => ({ id: 'm', ...data }));
    const saved = await service.guardarModelo(input);
    expect(saved?.slug).toMatch(/^manual-[0-9a-f-]{36}$/);
  });
  it('rechaza SVG, rutas temporales y archivos disfrazados como imagen', () => {
    for (const value of ['blob:temporal', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/png;base64,aG9sYQ==']) expect(() => validatePhoto(value)).toThrow();
    expect(validatePhoto('')).toBeNull();
  });
});
