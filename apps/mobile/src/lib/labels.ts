// Etiquetas en español para los enums del dominio, y grupos por capa.
export const LABEL: Record<string, string> = {
  // Roles
  ADMINISTRADOR: 'Administrador',
  TECNICO_CAMPO: 'Técnico de campo',
  // Estado usuario / operativo / instancia
  ACTIVO: 'Activo',
  INACTIVO: 'Inactivo',
  OPERATIVO: 'Operativo',
  MANTENIMIENTO: 'En mantenimiento',
  FALLA: 'Falla',
  RETIRADO: 'Retirado',
  // Clasificación en capas
  ENERGIA: '⚡ Energía',
  RED_ACTIVA: '🌐 Red activa',
  RADIO_RF: '📡 Radio RF',
  CABLEADO_PASIVO: '🔌 Cableado pasivo',
  PROTECCION: '🛡️ Protección',
  INFRAESTRUCTURA: '🏗️ Infraestructura',
  // Tipo de dispositivo
  SWITCH: 'Switch',
  ROUTER: 'Router',
  ANTENA: 'Antena',
  RADIO_ENLACE: 'Radio de enlace',
  UPS: 'UPS',
  FUENTE: 'Fuente',
  BATERIA: 'Batería',
  CABLE: 'Cable',
  CONECTOR: 'Conector',
  PATCH_PANEL: 'Patch panel',
  TORRE: 'Torre',
  RACK: 'Rack',
  CCTV: 'CCTV',
  REGULADOR: 'Regulador',
  OTRO: 'Otro',
  // Medios / enlaces
  RADIOENLACE_RF: 'Radioenlace RF',
  FIBRA_OPTICA: 'Fibra óptica',
  ACTIVADO: 'Activo',
  CAIDO: 'Caído',
  DEGRADADO: 'Degradado',
  // Protocolos / cables
  STP: 'STP',
  RSTP: 'RSTP',
  MSTP: 'MSTP',
  LACP: 'LACP',
  UTP_CAT5E: 'UTP Cat 5e',
  UTP_CAT6: 'UTP Cat 6',
  FIBRA_MONOMODO: 'Fibra monomodo',
  FIBRA_MULTIMODO: 'Fibra multimodo',
  COAXIAL: 'Coaxial',
  // Reportes
  FALLO: 'Fallo',
  VISITA: 'Visita',
  REPARACION: 'Reparación',
  EN_REVISION: 'En revisión',
  PENDIENTE: 'Pendiente',
  VALIDADA: 'Validada',
  RECHAZADA: 'Rechazada',
  TERMINADA: 'Terminada',
  // Documentos
  MANUAL: 'Manual',
  DIAGRAMA: 'Diagrama',
  FOTO: 'Foto',
  CERTIFICADO: 'Certificado',
} as const;

export function etiqueta(valor: string | null | undefined): string {
  if (!valor) return '—';
  return LABEL[valor] ?? valor;
}

/** Categorías visibles de la clasificación en 6 capas (orden de red). */
export const CAPAS_ORDEN = [
  'ENERGIA',
  'RED_ACTIVA',
  'RADIO_RF',
  'CABLEADO_PASIVO',
  'PROTECCION',
  'INFRAESTRUCTURA',
] as const;

/** Tipos de dispositivo agrupados por capa (para el selector del catálogo). */
export const TIPOS_POR_CAPA: Record<string, readonly string[]> = {
  ENERGIA: ['UPS', 'FUENTE', 'BATERIA', 'REGULADOR'],
  RED_ACTIVA: ['SWITCH', 'ROUTER'],
  RADIO_RF: ['ANTENA', 'RADIO_ENLACE'],
  CABLEADO_PASIVO: ['CABLE', 'CONECTOR', 'PATCH_PANEL'],
  PROTECCION: ['CCTV'],
  INFRAESTRUCTURA: ['TORRE', 'RACK'],
  OTRO: ['OTRO'],
} as const;