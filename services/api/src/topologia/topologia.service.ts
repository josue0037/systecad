import { CatalogoGeneralService } from './catalogo-general.service';
import { BadRequestException, Injectable, NotFoundException } from '@nestjs/common';
import { CategoriaCatalogoTopologia, EstadoInstancia, EstadoOperativo, Prisma } from '@compuzells/db';
import { FichaModeloSchema, validarDiagrama, type FichaModelo, type Resultado } from '@compuzells/core';
import { PrismaService } from '../prisma/prisma.service';
import { calcularEstadoDiagrama, validarConexion, validarPadresDispositivo } from './topologia.domain';
import { GuardarTopologiaDto } from './topologia.dto';

type Row = Record<string, any>;
const asRecord = (rows: Row[]) => Object.fromEntries(rows.map((r) => [r.clientId, r.value]));
const json = (v: unknown): Prisma.InputJsonValue => (v ?? []) as Prisma.InputJsonValue;
const estadoDb = (v: unknown): EstadoInstancia => {
  const x = String(v ?? 'operativo').toUpperCase();
  return (['OPERATIVO', 'MANTENIMIENTO', 'FALLA', 'RETIRADO'].includes(x) ? x : 'OPERATIVO') as EstadoInstancia;
};

export function validarAjustesInstancia(ficha: unknown, valor: unknown): Record<string, string> {
  if (valor === undefined) return {};
  if (!valor || typeof valor !== 'object' || Array.isArray(valor)) {
    throw new BadRequestException('Ajuste no válido para este modelo');
  }
  const ajustes = valor as Record<string, unknown>;
  const parse = FichaModeloSchema.safeParse(ficha);
  for (const [id, elegido] of Object.entries(ajustes)) {
    const definicion = parse.success ? parse.data.ajustes?.find(item => item.id === id) : undefined;
    if (typeof elegido !== 'string' || !definicion?.opciones.some(opcion => opcion.valor === elegido)) {
      throw new BadRequestException('Ajuste no válido para este modelo');
    }
  }
  return ajustes as Record<string, string>;
}

const SEEDS: Array<[string, CategoriaCatalogoTopologia, string, string?, string?]> = [
  ['ct_torre', 'TIPO_CONTENEDOR', 'Torre', 'tower'], ['ct_gabinete', 'TIPO_CONTENEDOR', 'Gabinete', 'server'],
  ['cfg_ip', 'CAMPO_CONFIGURACION', 'IP'], ['cfg_mascara', 'CAMPO_CONFIGURACION', 'Máscara'], ['cfg_gateway', 'CAMPO_CONFIGURACION', 'Gateway'],
  ['cfg_vlan', 'CAMPO_CONFIGURACION', 'VLAN'], ['cfg_ssid', 'CAMPO_CONFIGURACION', 'SSID'], ['cfg_clavewifi', 'CAMPO_CONFIGURACION', 'Clave WiFi'], ['cfg_dns', 'CAMPO_CONFIGURACION', 'DNS'],
  ['cable_utp', 'TIPO_CABLE', 'UTP'], ['cable_energia', 'TIPO_CABLE', 'Energía'], ['cable_coaxial', 'TIPO_CABLE', 'Coaxial'],
  ['proto_stp', 'PROTOCOLO', 'STP'], ['proto_rstp', 'PROTOCOLO', 'RSTP'], ['proto_mstp', 'PROTOCOLO', 'MSTP'], ['proto_lacp', 'PROTOCOLO', 'LACP'],
  ['pt_utp', 'TIPO_PUERTO', 'UTP'], ['pt_iec', 'TIPO_PUERTO', 'IEC'],
];

@Injectable()
export class TopologiaService {
  constructor(private readonly prisma: PrismaService, private readonly catalogo: CatalogoGeneralService) {}
  private key(diagramaId: string, clientId: string) { return `${diagramaId}:${clientId}`; }
  private clientId(diagramaId: string, id: string) { return id.startsWith(`${diagramaId}:`) ? id.slice(diagramaId.length + 1) : id; }

  async dispositivos() {
    const devices = await this.prisma.dispositivoTopologia.findMany({
      where: { deleted_at: null, diagrama: { nodo: { deleted_at: null } } },
      include: { modelo: { include: { catalogoGeneral: true } }, diagrama: { select: { nodoId: true } } },
    });
    return devices.map((d) => ({
      id: d.id,
      nodoId: d.diagrama.nodoId,
      numeroSerie: d.numeroSerie,
      catalogo: { nombreModelo: d.modelo.catalogoGeneral?.nombre ?? d.modelo.nombre, marca: d.modelo.catalogoGeneral?.marca ?? d.modelo.marca },
    }));
  }

  async obtener(nodoId: string) {
    const diagrama = await this.asegurar(nodoId);
    const d = await this.prisma.diagramaTopologia.findUniqueOrThrow({
      where: { id: diagrama.id },
      include: {
        edificios: { where: { deleted_at: null } },
        contenedores: { where: { deleted_at: null } },
        modelos: true,
        dispositivos: { where: { deleted_at: null } },
        conexiones: { where: { deleted_at: null } },
        catalogos: true
      },
    });
    const globalCatalog = await this.catalogo.obtener();
    const wrap = (clientId: string, value: Row) => ({ clientId, value: { id: clientId, ...value } });
    const entries = (cat: CategoriaCatalogoTopologia) => d.catalogos.filter((x) => x.categoria === cat).map((x) => ({ id: this.clientId(d.id, x.id), label: x.nombre, icon: x.icono ?? undefined, isCustom: x.personalizado }));
    const byClass: Record<string, unknown[]> = {};
    const dispositivosActivos = new Set(d.dispositivos.map(x => x.id));
    const conexionesActivas = d.conexiones.filter(c =>
      dispositivosActivos.has(c.dispositivoOrigenId) && dispositivosActivos.has(c.dispositivoDestinoId));
    for (const x of d.catalogos.filter((e) => e.categoria === 'TIPO_DISPOSITIVO')) (byClass[x.padreId ?? ''] ??= []).push({ id: this.clientId(d.id, x.id), label: x.nombre, icon: x.icono ?? undefined, isCustom: x.personalizado });
    return {
      diagram: { id: this.clientId(d.id, d.id), name: d.nombre, lat: d.latitud ?? undefined, lng: d.longitud ?? undefined, address: d.direccion ?? undefined, operativeStatus: d.estadoOperativo.toLowerCase(), manualStatusOverride: d.estadoManual?.toLowerCase() },
      buildings: asRecord(d.edificios.map((b) => wrap(this.clientId(d.id, b.id), { name: b.nombre, location: b.ubicacion ?? undefined, address: b.direccion ?? undefined, indications: b.indicaciones ?? undefined, photo: b.foto ?? undefined, x: b.posicionX, y: b.posicionY }))),
      containers: asRecord(d.contenedores.map((c) => wrap(this.clientId(d.id, c.id), { buildingId: c.edificioId ? this.clientId(d.id, c.edificioId) : undefined, name: c.nombre, inventoryNumber: c.numeroInventario ?? undefined, typeId: c.tipoId, observations: c.observaciones ?? undefined, photos: c.fotos, x: c.posicionX, y: c.posicionY }))),
      deviceModels: globalCatalog.deviceModels,
      devices: asRecord(d.dispositivos.map((x) => wrap(this.clientId(d.id, x.id), { modelId: d.modelos.find(m => m.id === x.modeloId)?.catalogoGeneralId, containerId: x.contenedorId ? this.clientId(d.id, x.contenedorId) : undefined, buildingId: x.edificioId ? this.clientId(d.id, x.edificioId) : undefined, serialNumber: x.numeroSerie ?? undefined, locationNote: x.ubicacion ?? undefined, observations: x.observaciones ?? undefined, notes: x.notas ?? undefined, photos: x.fotos, status: x.estado.toLowerCase(), config: x.configuracion, ajustes: x.ajustes, ports: x.puertos, x: x.posicionX, y: x.posicionY }))),
      connections: asRecord(conexionesActivas.map((c) => wrap(this.clientId(d.id, c.id), { name: c.nombre ?? undefined, cableTypeId: c.tipoCableId, color: c.color ?? undefined, protocolId: c.protocoloId ?? undefined, sourceDeviceId: this.clientId(d.id, c.dispositivoOrigenId), sourcePort: c.puertoOrigen ?? undefined, targetDeviceId: this.clientId(d.id, c.dispositivoDestinoId), targetPort: c.puertoDestino ?? undefined, physicalLabel: c.etiquetaFisica ?? undefined }))),
      catalogs: { containerTypes: entries('TIPO_CONTENEDOR'), classifications: globalCatalog.classifications, deviceTypesByClassification: globalCatalog.deviceTypesByClassification, configFieldKeys: entries('CAMPO_CONFIGURACION'), cableTypes: entries('TIPO_CABLE'), protocols: entries('PROTOCOLO'), portTypes: entries('TIPO_PUERTO') },
    };
  }

  async guardar(nodoId: string, dto: GuardarTopologiaDto) {
    const base = await this.asegurar(nodoId);
    const buildings = Object.values(dto.buildings) as Row[], containers = Object.values(dto.containers) as Row[];
    const devices = Object.values(dto.devices) as Row[], connections = Object.values(dto.connections) as Row[];
    const buildingIds = new Set(buildings.map((x) => x.id)), containerIds = new Set(containers.map((x) => x.id));
    // Shared fields in old snapshots never overwrite the authoritative catalog.
    const requestedModels = [...new Set(devices.map(x => String(x.modelId)))];
    const models = await this.prisma.modeloCatalogoGeneral.findMany({ where: { id: { in: requestedModels } } });
    const modelIds = new Set(models.map(x => x.id)), deviceIds = new Set(devices.map(x => x.id));
    const modeloPorId = new Map(models.map(modelo => [modelo.id, modelo]));
    const ajustesPorEquipo = new Map<string, Prisma.InputJsonValue>();
    const fichasPorModelo = new Map<string, FichaModelo>();
    for (const modelo of models) {
      const ficha = FichaModeloSchema.safeParse(modelo.ficha);
      if (ficha.success) fichasPorModelo.set(modelo.id, ficha.data);
    }
    if (dto.removed?.deviceModels?.length) throw new BadRequestException('Los modelos se administran desde el catálogo general');
    const references = await this.prisma.modeloDispositivoTopologia.findMany({ where: { diagramaId: base.id, catalogoGeneralId: { in: requestedModels } } });
    const modelReference = new Map(models.map(m => [m.id, references.find(r => r.catalogoGeneralId === m.id)?.id ?? this.key(base.id, m.id)]));
    for (const c of containers) if (c.buildingId && !buildingIds.has(c.buildingId)) throw new BadRequestException('Edificio de contenedor inválido');
    for (const d of devices) {
      validarPadresDispositivo({ edificioId: d.buildingId, contenedorId: d.containerId });
      if (!modelIds.has(d.modelId)) throw new BadRequestException('Modelo de dispositivo inválido');
      ajustesPorEquipo.set(d.id, validarAjustesInstancia(modeloPorId.get(d.modelId)?.ficha, d.ajustes) as Prisma.InputJsonValue);
      if (d.buildingId && !buildingIds.has(d.buildingId)) throw new BadRequestException('Edificio de dispositivo inválido');
      if (d.containerId && !containerIds.has(d.containerId)) throw new BadRequestException('Contenedor de dispositivo inválido');
    }
    const cablesDescartados = connections.filter(c => !deviceIds.has(c.sourceDeviceId) || !deviceIds.has(c.targetDeviceId)).map(c => c.id);
    const conexionesValidas = connections.filter(c => !cablesDescartados.includes(c.id));
    for (const c of conexionesValidas) validarConexion(c.sourceDeviceId, c.targetDeviceId);
    const equiposPorId = new Map(devices.map(d => [d.id, d]));
    const conexionesFicha = conexionesValidas.filter(c => {
      const origen = fichasPorModelo.get(equiposPorId.get(c.sourceDeviceId)?.modelId);
      const destino = fichasPorModelo.get(equiposPorId.get(c.targetDeviceId)?.modelId);
      return origen?.puertos.some(p => p.id === c.sourcePort) && destino?.puertos.some(p => p.id === c.targetPort);
    });
    const validaciones: Record<string, Resultado> = Object.fromEntries(validarDiagrama(
      [...fichasPorModelo.values()],
      devices.filter(d => fichasPorModelo.has(d.modelId)).map(d => ({
        id: d.id, modeloId: fichasPorModelo.get(d.modelId)!.id,
        ajustes: ajustesPorEquipo.get(d.id) as Record<string, string>,
      })),
      conexionesFicha.map(c => ({ id: c.id, desde: c.sourceDeviceId, puertoDesde: c.sourcePort,
        hacia: c.targetDeviceId, puertoHacia: c.targetPort })),
      {},
    ));
    // Un cable nuevo en un puerto ya ocupado se rechaza (QA-01). Los que ya estaban guardados
    // no bloquean el guardado: llegan como BLOQUEO en las validaciones para que se corrijan.
    const ocupadas = Object.entries(validaciones).filter(([, r]) => r.hallazgos.some(h => h.codigo === 'PUERTO_OCUPADO'));
    if (ocupadas.length) {
      const guardadas = new Set((await this.prisma.conexionTopologia.findMany({
        where: { diagramaId: base.id, deleted_at: null }, select: { id: true },
      })).map(c => c.id));
      const nueva = ocupadas.find(([id]) => !guardadas.has(this.key(base.id, id)));
      if (nueva) throw new BadRequestException(nueva[1].hallazgos.find(h => h.codigo === 'PUERTO_OCUPADO')!.mensaje);
    }
    const override = dto.diagram.manualStatusOverride ? String(dto.diagram.manualStatusOverride).toUpperCase() as EstadoOperativo : null;
    const estado = calcularEstadoDiagrama(devices.map((d) => estadoDb(d.status)), override);
    const catalogs = this.catalogRows(dto.catalogs).filter(e => !['CLASIFICACION', 'TIPO_DISPOSITIVO'].includes(e.categoria));
    await this.prisma.$transaction(async (tx) => {
      await tx.diagramaTopologia.update({ where: { id: base.id }, data: { nombre: String(dto.diagram.name || base.nombre), latitud: dto.diagram.lat ? String(dto.diagram.lat) : null, longitud: dto.diagram.lng ? String(dto.diagram.lng) : null, direccion: dto.diagram.address ? String(dto.diagram.address) : null, estadoOperativo: estado, estadoManual: override } });
      for (const e of catalogs) await tx.catalogoTopologia.upsert({ where: { id: this.key(base.id, e.id) }, create: { id: this.key(base.id, e.id), diagramaId: base.id, categoria: e.categoria as CategoriaCatalogoTopologia, nombre: String(e.nombre), icono: e.icono, personalizado: !!e.personalizado, padreId: e.padreId }, update: { nombre: e.nombre, icono: e.icono, personalizado: e.personalizado, padreId: e.padreId } });
      for (const b of buildings) await tx.edificioTopologia.upsert({ where: { id: this.key(base.id, b.id) }, create: { id: this.key(base.id, b.id), diagramaId: base.id, nombre: b.name, ubicacion: b.location, direccion: b.address, indicaciones: b.indications, foto: b.photo, posicionX: b.x, posicionY: b.y }, update: { nombre: b.name, ubicacion: b.location, direccion: b.address, indicaciones: b.indications, foto: b.photo, posicionX: b.x, posicionY: b.y, deleted_at: null } });
      for (const c of containers) await tx.contenedorTopologia.upsert({ where: { id: this.key(base.id, c.id) }, create: { id: this.key(base.id, c.id), diagramaId: base.id, edificioId: c.buildingId ? this.key(base.id, c.buildingId) : null, nombre: c.name, numeroInventario: c.inventoryNumber, tipoId: c.typeId, observaciones: c.observations, fotos: json(c.photos), posicionX: c.x, posicionY: c.y }, update: { edificioId: c.buildingId ? this.key(base.id, c.buildingId) : null, nombre: c.name, numeroInventario: c.inventoryNumber, tipoId: c.typeId, observaciones: c.observations, fotos: json(c.photos), posicionX: c.x, posicionY: c.y, deleted_at: null } });
      for (const m of models) await tx.modeloDispositivoTopologia.upsert({
        where: { id: modelReference.get(m.id)! },
        create: { id: modelReference.get(m.id)!, diagramaId: base.id, catalogoGeneralId: m.id, nombre: '', clasificacionId: '', tipoId: '' },
        update: {},
      });
      for (const d of devices) await tx.dispositivoTopologia.upsert({ where: { id: this.key(base.id, d.id) }, create: { id: this.key(base.id, d.id), diagramaId: base.id, modeloId: modelReference.get(d.modelId)!, contenedorId: d.containerId ? this.key(base.id, d.containerId) : null, edificioId: d.buildingId ? this.key(base.id, d.buildingId) : null, numeroSerie: d.serialNumber, ubicacion: d.locationNote, observaciones: d.observations, notas: d.notes, fotos: json(d.photos), estado: estadoDb(d.status), configuracion: json(d.config), ajustes: ajustesPorEquipo.get(d.id)!, puertos: json(d.ports), posicionX: d.x, posicionY: d.y }, update: { modeloId: modelReference.get(d.modelId)!, contenedorId: d.containerId ? this.key(base.id, d.containerId) : null, edificioId: d.buildingId ? this.key(base.id, d.buildingId) : null, numeroSerie: d.serialNumber, ubicacion: d.locationNote, observaciones: d.observations, notas: d.notes, fotos: json(d.photos), estado: estadoDb(d.status), configuracion: json(d.config), ajustes: ajustesPorEquipo.get(d.id)!, puertos: json(d.ports), posicionX: d.x, posicionY: d.y, deleted_at: null } });
      for (const c of conexionesValidas) await tx.conexionTopologia.upsert({ where: { id: this.key(base.id, c.id) }, create: { id: this.key(base.id, c.id), diagramaId: base.id, nombre: c.name, tipoCableId: c.cableTypeId, color: c.color, protocoloId: c.protocolId, dispositivoOrigenId: this.key(base.id, c.sourceDeviceId), puertoOrigen: c.sourcePort, dispositivoDestinoId: this.key(base.id, c.targetDeviceId), puertoDestino: c.targetPort, etiquetaFisica: c.physicalLabel }, update: { nombre: c.name, tipoCableId: c.cableTypeId, color: c.color, protocoloId: c.protocolId, dispositivoOrigenId: this.key(base.id, c.sourceDeviceId), puertoOrigen: c.sourcePort, dispositivoDestinoId: this.key(base.id, c.targetDeviceId), puertoDestino: c.targetPort, etiquetaFisica: c.physicalLabel, deleted_at: null } });
      if (cablesDescartados.length) await tx.conexionTopologia.updateMany({ where: { diagramaId: base.id, id: { in: cablesDescartados.map(id => this.key(base.id, id)) } }, data: { deleted_at: new Date() } });
      await this.aplicarBorrados(tx, base.id, dto.removed ?? {});
    });
    return { ...await this.obtener(nodoId), validaciones, cablesDescartados };
  }

  private async asegurar(nodoId: string) {
    const nodo = await this.prisma.nodo.findFirst({ where: { id: nodoId, deleted_at: null } });
    if (!nodo) throw new NotFoundException('Nodo no encontrado');
    const id = `diag_${nodoId}`;
    const d = await this.prisma.diagramaTopologia.upsert({ where: { nodoId }, create: { id, nodoId, nombre: nodo.nombreNodo, latitud: String(nodo.latitud), longitud: String(nodo.longitud), direccion: nodo.direccionFisica }, update: {} });
    await this.prisma.catalogoTopologia.createMany({ data: SEEDS.map(([sid, categoria, nombre, icono, padreId]) => ({ id: this.key(d.id, sid), diagramaId: d.id, categoria, nombre, icono, padreId, personalizado: false })), skipDuplicates: true });
    return d;
  }

  private catalogRows(c: Record<string, unknown>) {
    const rows: Row[] = [], add = (categoria: CategoriaCatalogoTopologia, list: any[] = [], padreId?: string) => list.forEach((e) => rows.push({ id: e.id, categoria, nombre: e.label, icono: e.icon, personalizado: !!e.isCustom, padreId }));
    add('TIPO_CONTENEDOR', c.containerTypes as any[]); add('CLASIFICACION', c.classifications as any[]); add('CAMPO_CONFIGURACION', c.configFieldKeys as any[]); add('TIPO_CABLE', c.cableTypes as any[]); add('PROTOCOLO', c.protocols as any[]); add('TIPO_PUERTO', c.portTypes as any[]);
    for (const [parent, list] of Object.entries((c.deviceTypesByClassification ?? {}) as Record<string, any[]>)) add('TIPO_DISPOSITIVO', list, parent);
    return rows;
  }

  private async aplicarBorrados(tx: Prisma.TransactionClient, d: string, removed: Record<string, string[]>) {
    const now = new Date();
    const keys = (name: string) => (removed[name] ?? []).map((id) => this.key(d, id));

    const buildingIds = keys('buildings'), containerIds = keys('containers'), deviceIds = keys('devices');

    // Las liberaciones del cliente ya se guardaron: solo caen los hijos aún anidados.
    // deleted_at:null conserva la fecha original al repetir un tombstone.
    if (keys('connections').length) await tx.conexionTopologia.updateMany({ where: { diagramaId: d, id: { in: keys('connections') } }, data: { deleted_at: now } });
    if (deviceIds.length || containerIds.length || buildingIds.length) {
      const where: Prisma.DispositivoTopologiaWhereInput = { diagramaId: d, deleted_at: null, OR: [
        { id: { in: deviceIds } },
        { edificioId: { in: buildingIds } },
        { contenedor: { diagramaId: d, OR: [{ id: { in: containerIds } }, { edificioId: { in: buildingIds } }] } },
      ] };
      const afectados = await tx.dispositivoTopologia.findMany({ where, select: { id: true } });
      const ids = afectados.map(equipo => equipo.id);
      if (ids.length) {
        await tx.conexionTopologia.updateMany({ where: { diagramaId: d, deleted_at: null, OR: [
          { dispositivoOrigenId: { in: ids } }, { dispositivoDestinoId: { in: ids } },
        ] }, data: { deleted_at: now } });
        await tx.dispositivoTopologia.updateMany({ where: { id: { in: ids } }, data: { deleted_at: now } });
      }
    }
    if (containerIds.length || buildingIds.length) await tx.contenedorTopologia.updateMany({
      where: { diagramaId: d, deleted_at: null, OR: [{ id: { in: containerIds } }, { edificioId: { in: buildingIds } }] },
      data: { deleted_at: now },
    });
    if (buildingIds.length) await tx.edificioTopologia.updateMany({ where: { diagramaId: d, deleted_at: null, id: { in: buildingIds } }, data: { deleted_at: now } });

    // Borrado físico para modelos y catálogos (no suelen tener soft delete por ser definiciones)
    if (keys('catalogs').length) await tx.catalogoTopologia.deleteMany({ where: { diagramaId: d, id: { in: keys('catalogs') } } });
  }
}
