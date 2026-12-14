import { fotosSueltas, PracticaService } from './practica.service';
import type { TecnicoBeta } from './tecnico.decorator';
import { TecnicosService } from './tecnicos.service';

const ana: TecnicoBeta = { correo: 'ana@x.mx', nombre: 'Ana', validador: true };

describe('técnicos de la beta', () => {
  type Fila = {
    correo: string;
    nombre: string;
    validador: boolean;
    terminos: string | null;
  };
  function armar(filas: Fila[]) {
    const update = jest.fn(
      ({
        where,
        data,
      }: {
        where: { correo: string };
        data: { terminos: string };
      }) => {
        const f = filas.find((x) => x.correo === where.correo)!;
        f.terminos = data.terminos;
        return Promise.resolve(f);
      },
    );
    const prisma = {
      tecnicoBeta: {
        findUnique: jest.fn(({ where }: { where: { correo: string } }) =>
          Promise.resolve(filas.find((x) => x.correo === where.correo) ?? null),
        ),
        update,
      },
    };
    return { s: new TecnicosService(prisma as never), update };
  }

  it('un correo sin fila no entra', async () => {
    const { s } = armar([]);
    expect(await s.estado('Nadie@X.mx ')).toMatchObject({
      registrado: false,
      validador: false,
      nombre: 'nadie@x.mx',
    });
  });

  it('da nombre y permiso sin importar mayúsculas, y anota los términos una vez', async () => {
    const { s, update } = armar([
      { correo: 'ana@x.mx', nombre: 'Ana', validador: true, terminos: null },
    ]);
    expect(await s.estado('ANA@x.mx')).toMatchObject({
      registrado: true,
      nombre: 'Ana',
      validador: true,
      terminos: '',
    });
    expect((await s.estado('ana@x.mx', '2026-10-01')).terminos).toBe(
      '2026-10-01',
    );
    await s.estado('ana@x.mx', '2026-10-01');
    expect(update).toHaveBeenCalledTimes(1);
    // una versión mal escrita no se anota
    await s.estado('ana@x.mx', 'ayer');
    expect(update).toHaveBeenCalledTimes(1);
  });
});

describe('lienzo común de Práctica', () => {
  function armar(revisionInicial: number | null) {
    let fila: {
      revision: number;
      datos: string;
      autorNombre: string;
      actualizado: Date;
    } | null =
      revisionInicial === null
        ? null
        : {
            revision: revisionInicial,
            datos: '{"a":1}',
            autorNombre: 'Luis',
            actualizado: new Date('2026-12-01T00:00:00Z'),
          };
    const borradas: string[] = [];
    const prisma = {
      topologiaPractica: {
        findUnique: jest.fn(() => Promise.resolve(fila)),
        create: jest.fn(
          ({
            data,
          }: {
            data: {
              revision: number;
              datos: string;
              autorNombre: string;
              actualizado: Date;
            };
          }) => {
            if (fila)
              return Promise.reject(
                Object.assign(new Error('dup'), { code: 'P2002' }),
              );
            fila = { ...data };
            return Promise.resolve(fila);
          },
        ),
        updateMany: jest.fn(
          ({
            where,
            data,
          }: {
            where: { revision: number };
            data: {
              revision: number;
              datos: string;
              autorNombre: string;
              actualizado: Date;
            };
          }) => {
            if (!fila || fila.revision !== where.revision)
              return Promise.resolve({ count: 0 });
            fila = { ...data };
            return Promise.resolve({ count: 1 });
          },
        ),
      },
      fotoPractica: {
        findMany: jest.fn(() =>
          Promise.resolve([{ id: 'usada-1' }, { id: 'suelta-2' }]),
        ),
        deleteMany: jest.fn(
          ({ where }: { where: { id: { in: string[] } } }) => {
            borradas.push(...where.id.in);
            return Promise.resolve({ count: where.id.in.length });
          },
        ),
      },
    };
    return { s: new PracticaService(prisma as never), borradas };
  }

  it('sin topología responde revisión 0', async () => {
    const { s } = armar(null);
    expect(await s.leer()).toMatchObject({ revision: 0, topologia: null });
  });

  it('la primera vez crea la revisión 1 y borra solo las fotos viejas que ya no aparecen', async () => {
    const { s, borradas } = armar(null);
    const r = await s.guardar(ana, 0, {
      foto: '/api/topologia/foto?id=usada-1',
    });
    expect(r).toMatchObject({ ok: true, revision: 1, autor: 'Ana' });
    expect(borradas).toEqual(['suelta-2']);
    expect((await s.leer()).topologia).toEqual({
      foto: '/api/topologia/foto?id=usada-1',
    });
  });

  it('guardar sobre una revisión vieja da conflicto con quién guardó', async () => {
    const { s } = armar(3);
    expect(await s.guardar(ana, 2, { b: 2 })).toMatchObject({
      conflicto: true,
      revision: 3,
      autor: 'Luis',
    });
    expect(await s.guardar(ana, 0, { b: 2 })).toMatchObject({
      conflicto: true,
    });
    expect(await s.guardar(ana, 3, { b: 2 })).toMatchObject({
      revision: 4,
      autor: 'Ana',
    });
  });

  it('rechaza lo que no es un objeto', async () => {
    const { s } = armar(null);
    await expect(s.guardar(ana, 0, [1, 2])).rejects.toThrow();
    await expect(s.guardar(ana, -1, {})).rejects.toThrow();
  });

  it('fotosSueltas deja las que siguen en la topología', () => {
    expect(
      fotosSueltas('{"x":"/api/topologia/foto?id=a1"}', ['a1', 'b2']),
    ).toEqual(['b2']);
  });
});
