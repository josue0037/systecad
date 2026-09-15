import { PrismaClient } from '@prisma/client'
import { hash } from 'bcryptjs'

const prisma = new PrismaClient()

async function main() {
  console.log('🌱 Seeding COMPUZELLS...')

  // Limpiar en orden de dependencias (seed regenerable)
  await prisma.documento.deleteMany()
  await prisma.reporte.deleteMany()
  await prisma.conexionInterna.deleteMany()
  await prisma.enlaceInternodo.deleteMany()
  await prisma.instanciaDispositivo.deleteMany()
  await prisma.catalogoDispositivo.deleteMany()
  await prisma.nodo.deleteMany()
  await prisma.usuario.deleteMany()
  await prisma.rol.deleteMany()

  // -------------------------------------------------------------------------
  // Roles
  // -------------------------------------------------------------------------
  const rolAdmin = await prisma.rol.create({ data: { nombre: 'ADMINISTRADOR' } })
  const rolTecnico = await prisma.rol.create({ data: { nombre: 'TECNICO_CAMPO' } })

  // -------------------------------------------------------------------------
  // Usuarios
  // -------------------------------------------------------------------------
  const passwordHash = await hash('CambiarMe123!', 12)

  const admin = await prisma.usuario.create({
    data: {
      nombre: 'Administrador del Sistema',
      email: 'admin@compuzells.local',
      passwordHash,
      rolId: rolAdmin.id,
      estado: 'ACTIVO',
    },
  })

  const tecnico = await prisma.usuario.create({
    data: {
      nombre: 'Técnico Demo',
      email: 'tecnico@compuzells.local',
      passwordHash,
      rolId: rolTecnico.id,
      estado: 'ACTIVO',
    },
  })

  // -------------------------------------------------------------------------
  // Nodos (coordenadas reales de CDMX y conurbación)
  // -------------------------------------------------------------------------
  const nodos = [
    { nombreNodo: 'Torre Centro', latitud: 19.4326, longitud: -99.1332, direccionFisica: 'Av. Juárez 66, Centro, CDMX', direccionIp: '10.10.1.1', macAddress: '00:11:22:33:44:55', potenciaDbm: 23, frecuenciaGhz: 5.8, estadoOperativo: 'OPERATIVO', alturaM: 45, accesoFisico: 'Azotea del edificio. Acceso por escalera de caracol.', responsable: 'Juan Pérez' },
    { nombreNodo: 'Torre Norte', latitud: 19.5405, longitud: -99.1953, direccionFisica: 'Vía Gustavo Baz, Tlalnepantla, EDOMEX', direccionIp: '10.10.1.2', macAddress: '00:11:22:33:44:56', potenciaDbm: 21, frecuenciaGhz: 5.8, estadoOperativo: 'OPERATIVO', alturaM: 60, accesoFisico: 'Torre en cerro, acceso vehicular hasta base.', responsable: 'María López' },
    { nombreNodo: 'Torre Sur', latitud: 19.2031, longitud: -99.1519, direccionFisica: 'Calz. Acoxpa 430, Tlalpan, CDMX', direccionIp: '10.10.1.3', macAddress: '00:11:22:33:44:57', potenciaDbm: 20, frecuenciaGhz: 5.1, estadoOperativo: 'OPERATIVO', alturaM: 38, accesoFisico: 'Caseta en azotea de centro comercial.', responsable: 'Carlos García' },
    { nombreNodo: 'Torre Oriente', latitud: 19.516, longitud: -98.8836, direccionFisica: 'Av. Vicente Riva Palacio, Texcoco, EDOMEX', direccionIp: '10.10.1.4', macAddress: '00:11:22:33:44:58', potenciaDbm: 22, frecuenciaGhz: 2.4, estadoOperativo: 'MANTENIMIENTO', alturaM: 52, accesoFisico: 'Torre de la antena municipal, llave en presidencia.', responsable: 'Ana Torres' },
    { nombreNodo: 'Torre Poniente', latitud: 19.36, longitud: -99.28, direccionFisica: 'Av. Constituyentes 900, Cuajimalpa, CDMX', direccionIp: '10.10.1.5', macAddress: '00:11:22:33:44:59', potenciaDbm: 24, frecuenciaGhz: 5.8, estadoOperativo: 'OPERATIVO', alturaM: 70, accesoFisico: 'Cerro, 4x4 recomendado.', responsable: 'Luis Ramírez' },
  ]

  for (const n of nodos) {
    await prisma.nodo.create({ data: n })
  }

  // -------------------------------------------------------------------------
  // Catálogo de dispositivos (flexible: características libres en JSONB)
  // -------------------------------------------------------------------------
  const catalogo = [
    {
      nombreModelo: 'PowerBeam 5AC Gen2',
      marca: 'Ubiquiti',
      modelo: 'PBE-5AC-Gen2',
      tipoDispositivo: 'ANTENA',
      clasificacion: 'RADIO_RF',
      caracteristicas: { ganancia_db: 25, banda_ghz: 5.8, polarizacion: 'V', interface: 'Gigabit Ethernet', protocolo: 'AirOS' },
      descripcion: 'Radio de enlace punto a punto de 5 GHz para larga distancia.',
      alimentacionElectrica: '24V/0.5A PoE',
    },
    {
      nombreModelo: 'Rocket 5AC Prism',
      marca: 'Ubiquiti',
      modelo: 'R5AC-PRISM',
      tipoDispositivo: 'RADIO_ENLACE',
      clasificacion: 'RADIO_RF',
      caracteristicas: { banda_ghz: 5, potencia_tx_dbm: 27, puerto: '1x 10/100/1000', sistema: 'airOS' },
      descripcion: 'Radio base para enlaces PtMP de 5 GHz.',
      alimentacionElectrica: '24V/0.5A PoE',
    },
    {
      nombreModelo: 'EdgeRouter X',
      marca: 'Ubiquiti',
      modelo: 'ER-X',
      tipoDispositivo: 'ROUTER',
      clasificacion: 'RED_ACTIVA',
      caracteristicas: { puertos: '5x 10/100/1000', vlan: true, nat: true, consumo_w: 5, chipset: 'MT7621' },
      descripcion: 'Router de borde con 5 puertos GbE.',
      alimentacionElectrica: '24V/0.5A PoE',
    },
    {
      nombreModelo: 'Switch Gigabit 8 Puertos',
      marca: 'TP-LINK',
      modelo: 'TL-SG108',
      tipoDispositivo: 'SWITCH',
      clasificacion: 'RED_ACTIVA',
      caracteristicas: { puertos: '8x 10/100/1000', poe: false, consumo_w: 1.8, chasis: 'metal' },
      descripcion: 'Switch de escritorio no administrable.',
      alimentacionElectrica: '5V/0.6A',
    },
    {
      nombreModelo: 'UPS 1500VA',
      marca: 'CyberPower',
      modelo: 'CP1500PFCLCD',
      tipoDispositivo: 'UPS',
      clasificacion: 'ENERGIA',
      caracteristicas: { va: 1500, potencia_w: 900, autonomia_min: 15, tomas: 10, waveform: 'senoidal' },
      descripcion: 'UPS senoidal con display LED.',
      alimentacionElectrica: '120V/10A',
    },
    {
      nombreModelo: 'Cable UTP Cat6',
      marca: 'Genérico',
      modelo: 'CAT6-BOX',
      tipoDispositivo: 'CABLE',
      clasificacion: 'CABLEADO_PASIVO',
      caracteristicas: { norma: 'TIA/EIA-568B', metros: 305, awg: 23, blindaje: 'UTP' },
      descripcion: 'Cable estructurado Cat6 en caja de 305 m.',
    },
    {
      nombreModelo: 'Gabinete Rack 12U',
      marca: 'Genérico',
      modelo: 'RACK-12U',
      tipoDispositivo: 'RACK',
      clasificacion: 'INFRAESTRUCTURA',
      caracteristicas: { unidades: 12, ancho: '19"', profundidad_cm: 60, ventilacion: true },
      descripcion: 'Gabinete de piso para equipos de red.',
    },
  ]

  for (const c of catalogo) {
    await prisma.catalogoDispositivo.create({ data: c })
  }

  // -------------------------------------------------------------------------
  // Instancias de dispositivos en nodos
  // -------------------------------------------------------------------------
  const torreCentro = await prisma.nodo.findFirstOrThrow({ where: { nombreNodo: 'Torre Centro' } })
  const torreNorte = await prisma.nodo.findFirstOrThrow({ where: { nombreNodo: 'Torre Norte' } })

  const catRouter = await prisma.catalogoDispositivo.findFirstOrThrow({ where: { nombreModelo: 'EdgeRouter X' } })
  const catSwitch = await prisma.catalogoDispositivo.findFirstOrThrow({ where: { nombreModelo: 'Switch Gigabit 8 Puertos' } })
  const catAntena = await prisma.catalogoDispositivo.findFirstOrThrow({ where: { nombreModelo: 'PowerBeam 5AC Gen2' } })
  const catUps = await prisma.catalogoDispositivo.findFirstOrThrow({ where: { nombreModelo: 'UPS 1500VA' } })

  const instRouterCentro = await prisma.instanciaDispositivo.create({
    data: {
      nodoId: torreCentro.id,
      catalogoId: catRouter.id,
      numeroSerie: 'ERX-001',
      ubicacionSitio: 'Rack 1 - U3',
      posicionX: 100,
      posicionY: 150,
      ipGestion: '10.10.1.1',
      fechaInstalacion: new Date('2025-03-15'),
      estadoInstancia: 'OPERATIVO',
      configuracion: { modelo_red: 'borde', nat: 'habilitado', vlan_trunk: 10 },
    },
  })

  const instSwitchCentro = await prisma.instanciaDispositivo.create({
    data: {
      nodoId: torreCentro.id,
      catalogoId: catSwitch.id,
      numeroSerie: 'TLS-002',
      ubicacionSitio: 'Rack 1 - U4',
      posicionX: 200,
      posicionY: 150,
      ipGestion: '10.10.1.10',
      fechaInstalacion: new Date('2025-03-15'),
      estadoInstancia: 'OPERATIVO',
      configuracion: { vlans: [10, 20], mtu: 1500 },
    },
  })

  const instAntenaCentro = await prisma.instanciaDispositivo.create({
    data: {
      nodoId: torreCentro.id,
      catalogoId: catAntena.id,
      numeroSerie: 'PB-5AC-011',
      ubicacionSitio: 'Mástil Superior',
      posicionX: 500,
      posicionY: 50,
      ipGestion: '10.10.1.20',
      fechaInstalacion: new Date('2025-04-02'),
      estadoInstancia: 'OPERATIVO',
      configuracion: { ssid: 'LINK-CENTRO-NORTE', frecuencia: 5.8, canal: 149 },
    },
  })

  // (La instancia del UPS no es necesaria, se deja comentada para no inflar el seed)
  void catUps

  // -------------------------------------------------------------------------
  // Enlace RF Torre Centro -> Torre Norte
  // -------------------------------------------------------------------------
  await prisma.enlaceInternodo.create({
    data: {
      nodoOrigenId: torreCentro.id,
      nodoDestinoId: torreNorte.id,
      equipoEmisor: 'Transmisor 1',
      equipoReceptor: 'Receptor 1',
      tipoMedio: 'RADIOENLACE_RF',
      estadoEnlace: 'ACTIVO',
      distanciaKm: 12.4,
      gananciaTxDb: 25,
      gananciaRxDb: 25,
      perdidaDb: 2.1,
      frecuenciaGhz: 5.8,
    },
  })

  // -------------------------------------------------------------------------
  // Conexión interna (router -> switch) en Torre Centro
  // -------------------------------------------------------------------------
  await prisma.conexionInterna.create({
    data: {
      instanciaOrigenId: instRouterCentro.id,
      puertoOrigen: 'ETH-01',
      instanciaDestinoId: instSwitchCentro.id,
      puertoDestino: 'ETH-01',
      protocolo: 'STP',
      tipoCable: 'UTP_CAT6',
      colorCable: '#FFC107',
      etiqueta: 'LINK-101',
    },
  })

  // -------------------------------------------------------------------------
  // Reporte demo
  // -------------------------------------------------------------------------
  await prisma.reporte.create({
    data: {
      nodoId: torreNorte.id,
      tipoReporte: 'FALLO',
      asunto: 'Pérdida parcial de señal en receptor principal',
      clasificacionDispositivo: 'Radio / Antena',
      observaciones: 'El enlace hacia Torre Centro degrada durante lluvias.',
      tecnicoId: tecnico.id,
      creadoPorId: admin.id,
      fechaAtencion: new Date('2026-09-20'),
      estadoReporte: 'PENDIENTE',
    },
  })

  console.log('✅ Seed completado:')
  console.log(`   - Roles: ${rolAdmin.nombre}, ${rolTecnico.nombre}`)
  console.log(`   - Usuarios: ${admin.email} (admin), ${tecnico.email} (técnico)`)
  console.log(`   - Nodos: ${nodos.length} creados`)
  console.log(`   - Catálogo: ${catalogo.length} modelos`)
  console.log('   - Instancias, 1 enlace RF, 1 conexión interna, 1 reporte')
  console.log('')
  console.log('🔑 Login admin: admin@compuzells.local / CambiarMe123!')
}

main()
  .catch((e) => {
    console.error(e)
    process.exit(1)
  })
  .finally(() => prisma.$disconnect())