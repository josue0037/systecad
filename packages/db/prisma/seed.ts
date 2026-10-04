import { PrismaClient } from '@prisma/client';
import { hash } from 'bcryptjs';
import { cargarEntradas, importarCatalogo } from '../scripts/importar-catalogo';

const prisma = new PrismaClient();

async function main() {
  const password = process.env.SEED_ADMIN_PASSWORD;
  if (!password) throw new Error('Define SEED_ADMIN_PASSWORD para ejecutar el seed');

  await prisma.documento.deleteMany();
  await prisma.reporte.deleteMany();
  await prisma.enlaceInternodo.deleteMany();
  await prisma.nodo.deleteMany();
  await prisma.usuario.deleteMany();
  await prisma.rol.deleteMany();

  const adminRole = await prisma.rol.create({ data: { nombre: 'ADMINISTRADOR' } });
  const tecnicoRole = await prisma.rol.create({ data: { nombre: 'TECNICO_CAMPO' } });
  const expertoRole = await prisma.rol.create({ data: { nombre: 'TECNICO_EXPERTO' } });
  const admin = await prisma.usuario.create({
    data: {
      nombre: 'Administrador del Sistema',
      email: 'admin@compuzells.local',
      passwordHash: await hash(password, 12),
      rolId: adminRole.id,
    },
  });
  await prisma.usuario.create({
    data: {
      nombre: 'Técnico Demo',
      email: 'tecnico@compuzells.local',
      passwordHash: await hash(password, 12),
      rolId: tecnicoRole.id,
    },
  });

  const { entradas, errores } = await cargarEntradas();
  if (errores.length) throw new Error(`Catálogo inválido: ${errores.join('; ')}`);
  const importacion = await importarCatalogo(prisma, entradas);
  if (importacion.errores.length) throw new Error(`No se pudo importar el catálogo: ${importacion.errores.join('; ')}`);
  const modeloDemo = await prisma.modeloCatalogoGeneral.findUniqueOrThrow({ where: { slug: 'ubiquiti-powerbeam-m2-400' } });
  await prisma.usuario.create({
    data: {
      nombre: 'Técnico Experto',
      email: 'experto@compuzells.local',
      passwordHash: await hash(password, 12),
      rolId: expertoRole.id,
    },
  });

  const centro = await prisma.nodo.create({
    data: {
      nombreNodo: 'Torre Centro',
      latitud: 19.4326,
      longitud: -99.1332,
      direccionFisica: 'Centro, CDMX',
      estadoOperativo: 'OPERATIVO',
    },
  });
  const norte = await prisma.nodo.create({
    data: {
      nombreNodo: 'Torre Norte',
      latitud: 19.5405,
      longitud: -99.1953,
      direccionFisica: 'Tlalnepantla, EDOMEX',
      estadoOperativo: 'OPERATIVO',
    },
  });

  const diagrams = await Promise.all([centro, norte].map((nodo) =>
    prisma.diagramaTopologia.create({
      data: {
        id: `diag_${nodo.id}`,
        nodoId: nodo.id,
        nombre: nodo.nombreNodo,
        latitud: nodo.latitud.toString(),
        longitud: nodo.longitud.toString(),
        direccion: nodo.direccionFisica,
      },
    }),
  ));

  for (const diagram of diagrams) {
    const key = (id: string) => `${diagram.id}:${id}`;
    await prisma.catalogoTopologia.createMany({
      data: [
        { id: key('ct_gabinete'), diagramaId: diagram.id, categoria: 'TIPO_CONTENEDOR', nombre: 'Gabinete', icono: 'server' },
      ],
    });
    const model = await prisma.modeloDispositivoTopologia.create({
      data: {
        id: key('powerbeam'),
        diagramaId: diagram.id,
        catalogoGeneralId: modeloDemo.id,
        nombre: modeloDemo.nombre,
        clasificacionId: modeloDemo.clasificacionId,
        tipoId: modeloDemo.tipoId,
        marca: modeloDemo.marca,
        modelo: modeloDemo.modelo,
        icono: 'radio',
      },
    });
    await prisma.dispositivoTopologia.create({
      data: {
        id: key('antena'),
        diagramaId: diagram.id,
        modeloId: model.id,
        numeroSerie: diagram.nodoId === centro.id ? 'PB-5AC-011' : 'PB-5AC-021',
        estado: 'OPERATIVO',
        posicionX: 300,
        posicionY: 60,
      },
    });
  }

  await prisma.enlaceInternodo.create({
    data: {
      nodoOrigenId: centro.id,
      nodoDestinoId: norte.id,
      instanciaEmisoraId: `${diagrams[0].id}:antena`,
      instanciaReceptoraId: `${diagrams[1].id}:antena`,
      tipoMedio: 'RADIOENLACE_RF',
      equipoEmisor: `${modeloDemo.nombre} · PB-M2-011`,
      equipoReceptor: `${modeloDemo.nombre} · PB-M2-021`,
    },
  });
  await prisma.reporte.create({
    data: {
      nodoId: norte.id,
      tipoReporte: 'FALLO',
      asunto: 'Revisar señal del receptor',
      tecnicoId: admin.id,
      creadoPorId: admin.id,
      estadoReporte: 'PENDIENTE',
    },
  });
  console.log('Seed de Compuzells completado con topología v2.');
}

main()
  .catch((error) => {
    console.error(error);
    process.exitCode = 1;
  })
  .finally(() => prisma.$disconnect());
