import { BadRequestException, ConflictException } from '@nestjs/common';
import { Role } from '@compuzells/db';
import { RolesGuard } from '../auth/guards/roles.guard';
import { CatalogoGeneralController } from './catalogo-general.controller';
import { CatalogoFichasService } from './catalogo-fichas.service';

const admin = { id: '11111111-1111-4111-8111-111111111111', email: 'admin@compuzells.local', rol: Role.ADMINISTRADOR };
const experto = { id: '22222222-2222-4222-8222-222222222222', email: 'experto@compuzells.local', rol: Role.TECNICO_EXPERTO };
const campo = { id: '33333333-3333-4333-8333-333333333333', email: 'campo@compuzells.local', rol: Role.TECNICO_CAMPO };
const ficha = {
  id: 'radio-prueba', modelo: 'Radio de prueba', marca: 'Marca', sigla: 'R', vista: 'radio-cpe', rol: 'radio',
  fidelidad: { fuente: 'Manual de prueba' }, frente: { pantalla: false, leds: [], botones: [] },
  puertos: [{ id: 'eth0', nombre: 'Ethernet', tipo: 'poe-in', conector: { familia: 'RJ45' }, poe: 'pasivo-24' }], estados: [],
};

function memoria() {
  let row: any = {
    id: 'modelo', slug: 'radio-prueba', ficha: null, fichaEstado: 'BORRADOR', fichaVersion: 0,
    fichaEditadaPorId: null, validadoPorId: null, validadoEn: null, motivoRechazo: null,
  };
  const db = {
    modeloCatalogoGeneral: {
      findUnique: jest.fn(async () => row),
      updateMany: jest.fn(async ({ where, data }: any) => {
        if (where.fichaVersion !== row.fichaVersion || (where.fichaEstado && where.fichaEstado !== row.fichaEstado)) return { count: 0 };
        row = { ...row, ...data, fichaVersion: data.fichaVersion?.increment ? row.fichaVersion + data.fichaVersion.increment : row.fichaVersion };
        return { count: 1 };
      }),
    },
    usuario: { findUnique: jest.fn(async () => ({ nombre: 'Técnico Experto', email: experto.email })) },
  };
  return { db, get row() { return row; }, set row(value: any) { row = value; } };
}

describe('flujo de fichas', () => {
  test('guardar, enviar, validar por otro técnico y editar validada', async () => {
    const repo = memoria();
    const service = new CatalogoFichasService(repo.db as any);
    expect((await service.guardar('modelo', ficha, admin)).fichaVersion).toBe(1);
    expect(repo.row.fichaEditadaPorId).toBe(admin.id);
    expect((await service.enviarRevision('modelo', admin)).fichaEstado).toBe('EN_REVISION');
    await expect(service.validar('modelo', { ...experto, id: admin.id })).rejects.toBeInstanceOf(ConflictException);
    const validada = await service.validar('modelo', experto);
    expect(validada.fichaEstado).toBe('VALIDADA');
    expect(validada.validadoPor).toEqual({ nombre: 'Técnico Experto', email: experto.email });
    expect((validada.ficha as typeof ficha).fidelidad).toMatchObject({ validadoPor: experto.email, fecha: expect.any(String) });
    const editada = await service.guardar('modelo', ficha, admin);
    expect(editada.fichaEstado).toBe('BORRADOR');
    expect(editada.fichaVersion).toBe(2);
    expect(editada.validadoPor).toBeNull();
    expect(editada.validadoEn).toBeNull();
  });

  test('rechazo con motivo y transiciones inválidas responden 400/409', async () => {
    const repo = memoria();
    const service = new CatalogoFichasService(repo.db as any);
    await expect(service.enviarRevision('modelo', admin)).rejects.toBeInstanceOf(ConflictException);
    await expect(service.validar('modelo', experto)).rejects.toBeInstanceOf(ConflictException);
    await expect(service.guardar('modelo', { id: 'x' }, admin)).rejects.toBeInstanceOf(BadRequestException);
    await service.guardar('modelo', ficha, admin);
    await service.enviarRevision('modelo', admin);
    await expect(service.rechazar('modelo', '  ', experto)).rejects.toBeInstanceOf(BadRequestException);
    const rechazada = await service.rechazar('modelo', 'Falta verificar LED', experto);
    expect(rechazada).toMatchObject({ fichaEstado: 'BORRADOR', motivoRechazo: 'Falta verificar LED' });
    await expect(service.rechazar('modelo', 'Otra vez', experto)).rejects.toBeInstanceOf(ConflictException);
  });

  test('id vacío adopta slug y ficha de otro modelo responde 400', async () => {
    const repo = memoria();
    const service = new CatalogoFichasService(repo.db as any);
    await expect(service.guardar('modelo', { ...ficha, id: 'otra-ficha' }, admin))
      .rejects.toMatchObject({ response: { message: 'La ficha es de otro modelo' } });
    expect(repo.db.modeloCatalogoGeneral.updateMany).not.toHaveBeenCalled();
    const guardada = await service.guardar('modelo', { ...ficha, id: '' }, admin);
    expect((guardada.ficha as typeof ficha).id).toBe('radio-prueba');
  });

  test('técnico de campo solo ve fichas validadas', async () => {
    const repo = memoria();
    const service = new CatalogoFichasService(repo.db as any);
    await service.guardar('modelo', ficha, admin);
    expect(await service.ver('modelo', campo)).toMatchObject({ ficha: null, fichaEstado: 'EN_REVISION' });
    await service.enviarRevision('modelo', admin);
    await service.validar('modelo', experto);
    expect((await service.ver('modelo', campo)).ficha).toMatchObject({ id: 'radio-prueba' });
  });

  test('metadatos de roles restringen edición y firma', () => {
    const roles = (method: keyof CatalogoGeneralController) => Reflect.getMetadata('roles', CatalogoGeneralController.prototype[method]);
    expect(roles('guardarFicha')).toEqual([Role.ADMINISTRADOR, Role.TECNICO_EXPERTO]);
    expect(roles('enviarFicha')).toEqual([Role.ADMINISTRADOR, Role.TECNICO_EXPERTO]);
    expect(roles('validarFicha')).toEqual([Role.TECNICO_EXPERTO]);
    expect(roles('rechazarFicha')).toEqual([Role.TECNICO_EXPERTO]);
    const guard = new RolesGuard({ getAllAndOverride: () => roles('validarFicha') } as any);
    const context = (user: typeof admin) => ({
      getHandler: () => CatalogoGeneralController.prototype.validarFicha,
      getClass: () => CatalogoGeneralController,
      switchToHttp: () => ({ getRequest: () => ({ user }) }),
    }) as any;
    expect(guard.canActivate(context(admin))).toBe(false);
    expect(guard.canActivate(context(campo))).toBe(false);
    expect(guard.canActivate(context(experto))).toBe(true);
  });
});
