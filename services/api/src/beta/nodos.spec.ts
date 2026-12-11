import { BadRequestException, ForbiddenException } from '@nestjs/common';
import { NodosService } from './nodos.service';
import type { TecnicoBeta } from './tecnico.decorator';

const ID = '0f1e2d3c-4b5a-4968-8776-655443322110';
const ana: TecnicoBeta = { correo: 'ana@x.mx', nombre: 'Ana', validador: true };
const luis: TecnicoBeta = {
  correo: 'luis@x.mx',
  nombre: 'Luis',
  validador: false,
};
const nodo = (serie: string) =>
  JSON.stringify({
    formato: 1,
    datos: {
      diagram: { name: 'Torre' },
      devices: { r1: { id: 'r1', modelId: 'router', serialNumber: serie } },
    },
  });

/** Prisma de mentira: un nodo con versiones 1 (serie A) y 2 (serie B). */
function armar(versionActual = 2) {
  const versiones = new Map([
    [1, nodo('A')],
    [2, nodo('B')],
  ]);
  const creadas: Record<string, unknown>[] = [];
  let actual = versionActual;
  const prisma = {
    nodoCompartido: {
      findFirst: jest.fn(() =>
        Promise.resolve({ id: ID, versionActual: actual }),
      ),
    },
    versionNodo: {
      findUnique: jest.fn(
        ({ where }: { where: { nodoId_numero: { numero: number } } }) => {
          const datos = versiones.get(where.nodoId_numero.numero);
          return Promise.resolve(datos ? { datos } : null);
        },
      ),
    },
    $transaction: jest.fn((f: (tx: unknown) => Promise<void>) =>
      f({
        nodoCompartido: {
          updateMany: ({
            where,
            data,
          }: {
            where: { versionActual: number };
            data: { versionActual: number };
          }) => {
            if (where.versionActual !== actual) return { count: 0 };
            actual = data.versionActual;
            return { count: 1 };
          },
        },
        versionNodo: {
          create: ({ data }: { data: Record<string, unknown> }) => {
            creadas.push(data);
            versiones.set(data.numero as number, data.datos as string);
          },
        },
      }),
    ),
  };
  return { s: new NodosService(prisma as never), creadas };
}
const error = async (p: Promise<unknown>) => {
  try {
    await p;
  } catch (e) {
    return e as BadRequestException;
  }
  throw new Error('no falló');
};
const mensaje = (e: BadRequestException) =>
  (e.getResponse() as { error: string }).error;

describe('cambios directos y restaurar', () => {
  it('solo un validador publica sin revisión o restaura', async () => {
    const { s } = armar();
    expect(
      await error(
        s.publicar(luis, ID, { base: 2, datos: nodo('C'), texto: 'Corrijo' }),
      ),
    ).toBeInstanceOf(ForbiddenException);
    expect(await error(s.restaurar(luis, ID, 1, 'Error'))).toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('publicar crea la versión siguiente con el nombre del validador y origen directo', async () => {
    const { s, creadas } = armar();
    expect(
      await s.publicar(ana, ID, {
        base: 2,
        datos: nodo('C'),
        texto: 'Corrijo la serie',
      }),
    ).toEqual({ ok: true, version: 3 });
    expect(creadas[0]).toMatchObject({
      numero: 3,
      origen: 'directo',
      propuestoNombre: 'Ana',
      aprobadoNombre: 'Ana',
      restauraDe: null,
    });
    expect(creadas[0].resumen).toMatch(/^Corrijo la serie · /);
  });

  it('publicar pide motivo y que algo cambie', async () => {
    const { s } = armar();
    expect(
      mensaje(
        await error(
          s.publicar(ana, ID, { base: 2, datos: nodo('C'), texto: ' x ' }),
        ),
      ),
    ).toMatch(/qué cambiaste/);
    expect(
      mensaje(
        await error(
          s.publicar(ana, ID, { base: 2, datos: nodo('B'), texto: 'Nada' }),
        ),
      ),
    ).toMatch(/ya está/);
  });

  it('si el nodo avanzó y se tocó lo mismo, no se publica', async () => {
    const { s } = armar();
    expect(
      mensaje(
        await error(
          s.publicar(ana, ID, {
            base: 1,
            datos: nodo('C'),
            texto: 'Desde la 1',
          }),
        ),
      ),
    ).toMatch(/la 2 ya cambió lo mismo/);
  });

  it('restaurar publica el contenido de la versión elegida como una nueva; no borra nada', async () => {
    const { s, creadas } = armar();
    expect(await s.restaurar(ana, ID, 1, 'La serie B fue un error')).toEqual({
      ok: true,
      version: 3,
    });
    expect(creadas[0]).toMatchObject({
      numero: 3,
      origen: 'restauracion',
      restauraDe: 1,
      datos: nodo('A'),
    });
    expect(creadas[0].resumen).toMatch(
      /^Se restauró la versión 1: La serie B fue un error/,
    );
    expect(mensaje(await error(s.restaurar(ana, ID, 3, 'Otra')))).toMatch(
      /ya es la versión actual/,
    );
    expect(mensaje(await error(s.restaurar(ana, ID, 2, 'x')))).toMatch(
      /por qué/,
    );
  });
});

describe('archivar y recuperar', () => {
  function conNodo(archivado: Date | null) {
    const update = jest.fn(() => Promise.resolve({}));
    const findFirst = jest.fn(() =>
      Promise.resolve({ id: ID, versionActual: 1, archivado }),
    );
    const s = new NodosService({
      nodoCompartido: { findFirst, update },
    } as never);
    return { s, update, findFirst };
  }

  it('solo un validador archiva o recupera', async () => {
    const { s } = conNodo(null);
    expect(await error(s.archivar(luis, ID, 'Repetido'))).toBeInstanceOf(
      ForbiddenException,
    );
    expect(await error(s.recuperar(luis, ID))).toBeInstanceOf(
      ForbiddenException,
    );
  });

  it('archivar guarda quién, cuándo y por qué; pide motivo', async () => {
    const { s, update } = conNodo(null);
    expect(mensaje(await error(s.archivar(ana, ID, ' x ')))).toMatch(/por qué/);
    expect(await s.archivar(ana, ID, 'Está repetido')).toEqual({ ok: true });
    const [args] = update.mock.calls[0] as unknown as [
      { where: unknown; data: Record<string, unknown> },
    ];
    expect(args.where).toEqual({ id: ID });
    expect(args.data).toMatchObject({
      archivadoPor: 'ana@x.mx',
      archivadoNombre: 'Ana',
      motivoArchivo: 'Está repetido',
    });
    expect(args.data.archivado).toBeInstanceOf(Date);
  });

  it('recuperar limpia el archivo; no se archiva dos veces', async () => {
    const a = conNodo(new Date());
    expect(mensaje(await error(a.s.archivar(ana, ID, 'Otra vez')))).toMatch(
      /ya está archivado/,
    );
    expect(await a.s.recuperar(ana, ID)).toEqual({ ok: true });
    expect(a.update).toHaveBeenCalledWith({
      where: { id: ID },
      data: {
        archivado: null,
        archivadoPor: null,
        archivadoNombre: null,
        motivoArchivo: null,
      },
    });
    expect(mensaje(await error(conNodo(null).s.recuperar(ana, ID)))).toMatch(
      /no está archivado/,
    );
  });

  it('un técnico no abre un nodo archivado', async () => {
    const { s, findFirst } = conNodo(null);
    await s.nodo(luis, ID);
    const [primera] = findFirst.mock.calls[0] as unknown as [
      { where: Record<string, unknown> },
    ];
    expect(primera.where).toMatchObject({ id: ID, archivado: null });
    await s.nodo(ana, ID);
    expect(findFirst).toHaveBeenLastCalledWith({ where: { id: ID } });
  });
});
