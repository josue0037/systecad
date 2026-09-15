// Paleta COMPUZELLS — tema de la web admin
export const colors = {
  primary: '#0B6BCB',
  primaryDark: '#084E9C',
  accent: '#13C4A3',
  bg: '#F4F6F9',
  surface: '#FFFFFF',
  border: '#DCE1E8',
  text: '#17202E',
  textMuted: '#67737F',
  danger: '#D93025',
  success: '#188A42',
  warning: '#F59E0B',
  white: '#FFFFFF',
} as const;

export const spacing = {
  xs: 4,
  sm: 8,
  md: 12,
  lg: 16,
  xl: 24,
  xxl: 32,
} as const;

export const radius = {
  sm: 6,
  md: 10,
  lg: 14,
} as const;

export const shadow = {
  shadowColor: '#0F172A',
  shadowOffset: { width: 0, height: 2 },
  shadowOpacity: 0.08,
  shadowRadius: 6,
  elevation: 2,
} as const;

// Colores por capa (clasificación en 6 capas de telecom)
export const capasColor: Record<string, string> = {
  ENERGIA: '#F59E0B',
  RED_ACTIVA: '#0B6BCB',
  RADIO_RF: '#7C3AED',
  CABLEADO_PASIVO: '#64748B',
  PROTECCION: '#16A34A',
  INFRAESTRUCTURA: '#92400E',
} as const;

// Colores de estado operativo / instancia
export const estadoColor: Record<string, string> = {
  OPERATIVO: '#188A42',
  MANTENIMIENTO: '#F59E0B',
  FALLA: '#D93025',
  RETIRADO: '#64748B',
  CAIDO: '#D93025',
  DEGRADADO: '#F59E0B',
  ACTIVO: '#188A42',
  INACTIVO: '#64748B',
} as const;