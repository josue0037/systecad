import { PrismaClient } from '@prisma/client';
import { config as loadEnv } from 'dotenv';
import { resolve } from 'node:path';

interface Cable { id: string; desde: string; puertoDesde: string; hacia: string; puertoHacia: string; medio: 'CA' | 'CD' | 'UTP' }
interface Equipo { id: string; slug: string; x: number; y: number; ajustes?: Record<string, string> }
interface Escenario { id: string; nodoId: string; nombre: string; equipos: Equipo[]; cables: Cable[] }
const escenarios: Escenario[] = [
  { id: 'cap-alimentacion-cfe', nodoId: 'a1100000-0000-4000-8000-000000000001', nombre: 'Sitio con CFE',
    equipos: [
      { id: 'red', slug: 'linea-cfe', x: 80, y: 100 },
      { id: 'regleta', slug: 'regleta-6-tomas', x: 550, y: 100 },
      { id: 'eliminador', slug: 'eliminador-hex-s-24v-1-2a', x: 1050, y: 80 },
      { id: 'hex', slug: 'mikrotik-hex-s-rb760igs', x: 1500, y: 80 },
      { id: 'inyector', slug: 'inyector-cambium-epmp3000-56v', x: 1050, y: 400 },
      { id: 'radio', slug: 'cambium-epmp-3000', x: 1500, y: 400 },
    ],
    cables: [
      { id: 'red-regleta', desde: 'red', puertoDesde: 'ac-out-1', hacia: 'regleta', puertoHacia: 'ac-in', medio: 'CA' },
      { id: 'regleta-eliminador', desde: 'regleta', puertoDesde: 'ac-out-1', hacia: 'eliminador', puertoHacia: 'ac-in', medio: 'CA' },
      { id: 'eliminador-hex-p', desde: 'eliminador', puertoDesde: 'dc-p', hacia: 'hex', puertoHacia: 'dc-p', medio: 'CD' },
      { id: 'eliminador-hex-n', desde: 'eliminador', puertoDesde: 'dc-n', hacia: 'hex', puertoHacia: 'dc-n', medio: 'CD' },
      { id: 'regleta-inyector', desde: 'regleta', puertoDesde: 'ac-out-2', hacia: 'inyector', puertoHacia: 'ac-in', medio: 'CA' },
      { id: 'inyector-radio', desde: 'inyector', puertoDesde: 'poe-out', hacia: 'radio', puertoHacia: 'eth0', medio: 'UTP' },
    ] },
  { id: 'cap-alimentacion-solar', nodoId: 'a1100000-0000-4000-8000-000000000002', nombre: 'Sitio solar',
    // Cadena real: el panel carga la batería por el controlador y un inversor da la CA del eliminador.
    equipos: [
      { id: 'panel', slug: 'panel-longi-hi-mo-x10-540w', x: 60, y: 60 },
      { id: 'mppt', slug: 'mppt-40a-voc100-xtra4210n', x: 420, y: 60 },
      { id: 'bateria', slug: 'bateria-agm-12v-100ah-pl100d12v2', x: 820, y: 60 },
      { id: 'inversor', slug: 'inversor-contactos-12v-300w', x: 820, y: 420 },
      { id: 'eliminador', slug: 'eliminador-hex-s-24v-1-2a', x: 1240, y: 420 },
      { id: 'hex', slug: 'mikrotik-hex-s-rb760igs', x: 1620, y: 400 },
    ],
    // El router se alimenta con su eliminador original; en un sitio solar la CA sale del inversor.
    cables: [
      { id: 'panel-mppt-p', desde: 'panel', puertoDesde: 'pv-p', hacia: 'mppt', puertoHacia: 'pv-p', medio: 'CD' },
      { id: 'panel-mppt-n', desde: 'panel', puertoDesde: 'pv-n', hacia: 'mppt', puertoHacia: 'pv-n', medio: 'CD' },
      { id: 'mppt-bateria-p', desde: 'mppt', puertoDesde: 'bat-p', hacia: 'bateria', puertoHacia: 't-p', medio: 'CD' },
      { id: 'mppt-bateria-n', desde: 'mppt', puertoDesde: 'bat-n', hacia: 'bateria', puertoHacia: 't-n', medio: 'CD' },
      { id: 'bateria-inversor-p', desde: 'bateria', puertoDesde: 't-p', hacia: 'inversor', puertoHacia: 'dc-p', medio: 'CD' },
      { id: 'bateria-inversor-n', desde: 'bateria', puertoDesde: 't-n', hacia: 'inversor', puertoHacia: 'dc-n', medio: 'CD' },
      { id: 'inversor-eliminador', desde: 'inversor', puertoDesde: 'ac-out-1', hacia: 'eliminador', puertoHacia: 'ac-in', medio: 'CA' },
      { id: 'eliminador-hex-p', desde: 'eliminador', puertoDesde: 'dc-p', hacia: 'hex', puertoHacia: 'dc-p', medio: 'CD' },
      { id: 'eliminador-hex-n', desde: 'eliminador', puertoDesde: 'dc-n', hacia: 'hex', puertoHacia: 'dc-n', medio: 'CD' },
    ] },
];

export function validarEscenarios() {
  for (const plan of escenarios) {
    const ids = new Set(plan.equipos.map(e => e.id));
    if (ids.size !== plan.equipos.length) throw new Error(`Equipos duplicados: ${plan.id}`);
    for (const c of plan.cables) if (!ids.has(c.desde) || !ids.has(c.hacia))
      throw new Error(`Cable ${c.id} refiere a equipo inexistente`);
  }
  return escenarios.map(plan => ({ nombre: plan.nombre, equipos: plan.equipos.length, cables: plan.cables.length }));
}

async function sembrar(prisma: PrismaClient, plan: Escenario) {
  const nodo = await prisma.nodo.findUnique({ where: { id: plan.nodoId } });
  if (nodo && nodo.nombreNodo !== plan.nombre) throw new Error(`ID de nodo ocupado: ${plan.nodoId}`);
  if (!nodo) await prisma.nodo.create({ data: { id: plan.nodoId, nombreNodo: plan.nombre,
    latitud: '19.43260000', longitud: '-99.13320000', indicaciones: 'Escenario ficticio de capacitación' } });
  await prisma.diagramaTopologia.upsert({ where: { id: plan.id }, update: {},
    create: { id: plan.id, nodoId: plan.nodoId, nombre: plan.nombre } });
  const clasificacionId = `${plan.id}:clasificacion`;
  await prisma.catalogoTopologia.upsert({ where: { id: clasificacionId }, update: {},
    create: { id: clasificacionId, diagramaId: plan.id, categoria: 'CLASIFICACION', nombre: 'Alimentación y red' } });
  const tipoId = `${plan.id}:tipo`;
  await prisma.catalogoTopologia.upsert({ where: { id: tipoId }, update: {},
    create: { id: tipoId, diagramaId: plan.id, categoria: 'TIPO_DISPOSITIVO', nombre: 'Equipo eléctrico', padreId: clasificacionId } });
  for (const medio of ['CA', 'CD', 'UTP'] as const) {
    const id = `${plan.id}:cable-${medio.toLowerCase()}`;
    await prisma.catalogoTopologia.upsert({ where: { id }, update: {},
      create: { id, diagramaId: plan.id, categoria: 'TIPO_CABLE', nombre: medio } });
  }
  for (const e of plan.equipos) {
    const global = await prisma.modeloCatalogoGeneral.findUnique({ where: { slug: e.slug } });
    if (!global?.ficha) throw new Error(`Importa primero la ficha ${e.slug}`);
    const modeloId = `${plan.id}:modelo-${e.id}`;
    await prisma.modeloDispositivoTopologia.upsert({ where: { id: modeloId }, update: {}, create: {
      id: modeloId, diagramaId: plan.id, catalogoGeneralId: global.id, nombre: global.nombre,
      clasificacionId, tipoId, marca: global.marca, modelo: global.modelo,
    } });
    await prisma.dispositivoTopologia.upsert({ where: { id: `${plan.id}:${e.id}` }, update: {}, create: {
      id: `${plan.id}:${e.id}`, diagramaId: plan.id, modeloId,
      posicionX: e.x, posicionY: e.y, ajustes: e.ajustes ?? {},
    } });
  }
  for (const c of plan.cables) {
    await prisma.conexionTopologia.upsert({ where: { id: `${plan.id}:${c.id}` }, update: {}, create: {
      id: `${plan.id}:${c.id}`, diagramaId: plan.id, nombre: c.id,
      tipoCableId: `${plan.id}:cable-${c.medio.toLowerCase()}`,
      dispositivoOrigenId: `${plan.id}:${c.desde}`, puertoOrigen: c.puertoDesde,
      dispositivoDestinoId: `${plan.id}:${c.hacia}`, puertoDestino: c.puertoHacia,
    } });
  }
}

async function main() {
  const resumen = validarEscenarios();
  if (!process.argv.includes('--apply')) { console.log(JSON.stringify(resumen, null, 2)); return; }
  loadEnv({ path: resolve(__dirname, '../.env') });
  const prisma = new PrismaClient();
  try { for (const plan of escenarios) await sembrar(prisma, plan); console.log(JSON.stringify(resumen, null, 2)); }
  finally { await prisma.$disconnect(); }
}
if (process.argv[1]?.replaceAll('\\', '/').endsWith('/seed-alimentacion.ts')) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
