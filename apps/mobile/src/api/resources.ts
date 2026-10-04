import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { apiFetch } from '../lib/api';

// ---------------------------------------------------------------------------
// Helpers
// ---------------------------------------------------------------------------
function qs(params?: Record<string, unknown>): string {
  if (!params) return '';
  const u = new URLSearchParams();
  for (const [k, v] of Object.entries(params)) {
    if (v !== undefined && v !== null && v !== '') u.set(k, String(v));
  }
  return u.toString();
}

// ---------------------------------------------------------------------------
// Nodos
// ---------------------------------------------------------------------------
export type NodoRef = Pick<Nodo, 'id' | 'nombreNodo'>;

export interface Nodo {
  id: string;
  nombreNodo: string;
  latitud: number;
  longitud: number;
  direccionFisica: string | null;
  direccionIp: string | null;
  macAddress: string | null;
  potenciaDbm: number | null;
  frecuenciaGhz: number | null;
  estadoOperativo: string;
  alturaM: number | null;
  accesoFisico: string | null;
  responsable: string | null;
  indicaciones?: string | null;
  imagenes?: unknown[] | null;
  created_at: string;
  instanciasN?: number;
}

export function useNodos(buscar?: string) {
  return useQuery<Nodo[]>({
    queryKey: ['nodos', buscar],
    queryFn: () => apiFetch(`/nodos${buscar ? `?buscar=${encodeURIComponent(buscar)}` : ''}`),
  });
}

export function useNodo(id?: string) {
  return useQuery<Nodo>({
    queryKey: ['nodo', id],
    queryFn: () => apiFetch(`/nodos/${id}`),
    enabled: !!id,
  });
}

export function useNodosPorRadio(lat: number, lng: number, radioM: number) {
  return useQuery<Nodo[]>({
    queryKey: ['nodos', 'radio', lat, lng, radioM],
    queryFn: () => apiFetch(`/nodos/radio?lat=${lat}&lng=${lng}&radioM=${radioM}`),
  });
}

export function useNodoMutations() {
  const qc = useQueryClient();
  const crear = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiFetch('/nodos', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nodos'] }),
  });
  const actualizar = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      apiFetch(`/nodos/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nodos'] }),
  });
  const eliminar = useMutation({
    mutationFn: (id: string) =>
      apiFetch(`/nodos/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['nodos'] }),
  });
  return { crear, actualizar, eliminar };
}

// Dispositivos de la topología disponibles como extremos de enlaces RF.
export interface Instancia {
  id: string;
  nodoId: string;
  numeroSerie: string | null;
  catalogo?: { nombreModelo: string; marca: string | null };
}

export function useInstancias() {
  return useQuery<Instancia[]>({
    queryKey: ['topologia', 'dispositivos'],
    queryFn: () => apiFetch('/topologia/dispositivos'),
  });
}


// ---------------------------------------------------------------------------
// Enlaces RF entre nodos
// ---------------------------------------------------------------------------
/** Instancia referenciada por un leg del enlace (dispositivo que radia). */
export interface InstanciaRef {
  id: string;
  numeroSerie: string | null;
  modelo?: { nombre: string; marca: string | null };
}

export interface Enlace {
  id: string;
  nodoOrigenId: string;
  nodoDestinoId: string;
  instanciaEmisoraId: string | null;
  instanciaReceptoraId: string | null;
  // Estado por leg: TX = sentido origen→destino; RX = sentido destino→origen
  estadoLegTx: string;
  estadoLegRx: string;
  equipoEmisor: string | null;
  equipoReceptor: string | null;
  tipoMedio: string;
  estadoEnlace: string;
  distanciaKm: number | null;
  gananciaTxDb: number | null;
  gananciaRxDb: number | null;
  perdidaDb: number | null;
  frecuenciaGhz: number | null;
  created_at: string;
  nodoOrigen?: { id: string; nombreNodo: string };
  nodoDestino?: { id: string; nombreNodo: string };
  instanciaEmisora?: InstanciaRef;
  instanciaReceptora?: InstanciaRef;
}

export function useEnlaces() {
  return useQuery<Enlace[]>({
    queryKey: ['enlaces'],
    queryFn: () => apiFetch('/enlaces'),
  });
}

/** Enlaces y flujos en los que participa un nodo (como origen o destino). */
export function useEnlacesDelNodo(nodoId?: string) {
  return useQuery<Enlace[]>({
    queryKey: ['enlaces', nodoId],
    queryFn: () => apiFetch(`/enlaces?nodoId=${encodeURIComponent(nodoId!)}`),
    enabled: !!nodoId,
  });
}

export interface ConexionNodoInput {
  perspectivaNodoId: string;
  nodoRemotoId: string;
  instanciaPropiaId: string;
  instanciaRemotaId: string;
  sentido: 'EMITE' | 'RECIBE';
  tipoMedio: string;
  enlaceId?: string;
  estadoLeg?: string;
  frecuenciaGhz?: number;
  distanciaKm?: number;
  gananciaTxDb?: number;
  gananciaRxDb?: number;
  perdidaDb?: number;
}

export function useConexionNodoMutation() {
  const qc = useQueryClient();
  return useMutation({
    mutationFn: (data: ConexionNodoInput) =>
      apiFetch('/enlaces/conexion-nodo', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: (_data, vars) => {
      qc.invalidateQueries({ queryKey: ['enlaces'] });
      qc.invalidateQueries({ queryKey: ['nodo'] });
    },
  });
}

export function useEnlaceMutations() {
  const qc = useQueryClient();
  const crear = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiFetch('/enlaces', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['enlaces'] }),
  });
  const actualizar = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      apiFetch(`/enlaces/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['enlaces'] }),
  });
  const eliminar = useMutation({
    mutationFn: (id: string) => apiFetch(`/enlaces/${id}`, { method: 'DELETE' }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['enlaces'] }),
  });
  return { crear, actualizar, eliminar };
}


// ---------------------------------------------------------------------------
// Reportes
// ---------------------------------------------------------------------------
export interface Reporte {
  id: string;
  nodoId: string | null;
  enlaceId: string | null;
  tipoReporte: string;
  asunto: string;
  clasificacionDispositivo: string | null;
  observaciones: string | null;
  tecnicoId: string | null;
  creadoPorId: string | null;
  fechaAtencion: string | null;
  horaAtencion: string | null;
  estadoReporte: string;
  created_at: string;
  nodo?: { id: string; nombreNodo: string };
  tecnico?: { id: string; nombre: string } | null;
  creadoPor?: { id: string; nombre: string } | null;
}

export function useReportes(filtros?: Record<string, string>) {
  return useQuery<Reporte[]>({
    queryKey: ['reportes', filtros],
    queryFn: () => apiFetch(`/reportes?${qs(filtros)}`),
  });
}

export function useReporteMutations() {
  const qc = useQueryClient();
  const crear = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiFetch('/reportes', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reportes'] }),
  });
  const actualizar = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      apiFetch(`/reportes/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['reportes'] }),
  });
  return { crear, actualizar };
}

// ---------------------------------------------------------------------------
// Usuarios
// ---------------------------------------------------------------------------
export interface Usuario {
  id: string;
  nombre: string;
  email: string;
  rolId: string;
  estado: string;
  created_at: string;
  rol?: { id: string; nombre: string };
}

export function useUsuarios() {
  return useQuery<Usuario[]>({
    queryKey: ['usuarios'],
    queryFn: () => apiFetch('/usuarios'),
  });
}

export function useUsuarioMutations() {
  const qc = useQueryClient();
  const crear = useMutation({
    mutationFn: (data: Record<string, unknown>) =>
      apiFetch('/usuarios', { method: 'POST', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['usuarios'] }),
  });
  const actualizar = useMutation({
    mutationFn: ({ id, data }: { id: string; data: Record<string, unknown> }) =>
      apiFetch(`/usuarios/${id}`, { method: 'PATCH', body: JSON.stringify(data) }),
    onSuccess: () => qc.invalidateQueries({ queryKey: ['usuarios'] }),
  });
  return { crear, actualizar };
}
