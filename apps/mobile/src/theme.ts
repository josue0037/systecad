// Paleta COMPUZELLS — tema de la web admin.
// Alineada con el estilo de Topología (lienzo): fondos slate, superficies
// blancas con borde sutil, sin sombras, acento azul. Los tokens conservan sus
// nombres para no tocar los imports de las pantallas.
export const colors = {
  primary: '#2563EB',
  primaryDark: '#1D4ED8',
  accent: '#13C4A3',
  bg: '#F8FAFC',
  surface: '#FFFFFF',
  border: '#E2E8F0',
  text: '#0F172A',
  textMuted: '#64748B',
  danger: '#DC2626',
  success: '#16A34A',
  warning: '#D97706',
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
  md: 8,
  lg: 12,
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

// Colores de estado operativo / instancia (paleta Tailwind como STATUS_COLOR del lienzo)
export const estadoColor: Record<string, string> = {
  OPERATIVO: '#16A34A',
  MANTENIMIENTO: '#D97706',
  FALLA: '#DC2626',
  RETIRADO: '#6B7280',
  CAIDO: '#DC2626',
  DEGRADADO: '#D97706',
  ACTIVO: '#16A34A',
  INACTIVO: '#6B7280',
} as const;