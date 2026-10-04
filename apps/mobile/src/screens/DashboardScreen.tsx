import { EquipoIcono } from '../components/EquipoIcono';
import React, { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { useNodos } from '../api/resources';
import { useInstancias } from '../api/resources';
import { useEnlaces, useEnlaceMutations } from '../api/resources';
import { useReportes } from '../api/resources';
import { useUsuarios } from '../api/resources';
import { NodoMapa } from '../components/NodoMapa';
import { EnlaceOverlay } from '../components/EnlaceOverlay';
import { useIsNarrow } from '../components/ui';
import { confirmar } from '../lib/confirm';

/** Grid de tarjetas: 1 columna en móviles, 2 en tabletas, N en escritorio. */
function cardBasis(narrow: boolean, tiny: boolean) {
  return {
    flexGrow: 1,
    minWidth: 0,
    flexBasis: tiny ? '100%' : narrow ? '45%' : 'auto',
  } as const;
}

function StatCard({
  icono,
  label,
  value,
  color,
  style,
}: {
  icono: string;
  label: string;
  value: number;
  color?: string;
  style?: object;
}) {
  const c = color ?? colors.textMuted;
  return (
    <View style={[styles.statCard, style]}>
      <View style={[styles.statIcon, { backgroundColor: `${c}14` }]}>
        <EquipoIcono valor={icono} color={c} size={18} />
      </View>
      <View style={{ flex: 1 }}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
    </View>
  );
}

export function DashboardScreen() {
  const { data: nodos } = useNodos();
  const { data: dispositivos } = useInstancias();
  const { data: enlaces } = useEnlaces();
  const { data: reportes } = useReportes();
  const { data: usuarios } = useUsuarios();
  const { eliminar: eliminarEnlace } = useEnlaceMutations();
  const narrow = useIsNarrow(860);
  const tiny = useIsNarrow(520);
  // Enlace seleccionado al hacer clic en su línea del mapa (overlay RF-13).
  const [enlaceSelId, setEnlaceSelId] = useState<string | null>(null);
  const enlaceSel = (enlaces ?? []).find((e) => e.id === enlaceSelId) ?? null;

  const eliminarEnlaceSel = (id: string) => {
    const e = (enlaces ?? []).find((x) => x.id === id);
    const nombre = e
      ? `${e.nodoOrigen?.nombreNodo ?? ''} ➜ ${e.nodoDestino?.nombreNodo ?? ''}`
      : 'enlace';
    if (!confirmar(`¿Eliminar el enlace ${nombre}?`)) return;
    eliminarEnlace.mutate(id);
    setEnlaceSelId(null);
  };

  const reportesPendientes = (reportes ?? []).filter(
    (r) => r.estadoReporte === 'EN_REVISION' || r.estadoReporte === 'PENDIENTE',
  ).length;
  const enlacesActivos = (enlaces ?? []).filter(
    (e) => e.estadoEnlace === 'ACTIVO',
  ).length;

  // Memoizado: si `centro` fuera un objeto literal nuevo por render, NodoMapa
  // (cuyo effect depende de él) reconstruiría el mapa en cada render y las
  // líneas de enlaces nunca llegarían a dibujarse estables.
  const centro = useMemo(() => ({ lat: 19.4326, lng: -99.1332 }), []);

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
      {/* ── Estadísticas ────────────────────────────────────────────── */}
      <View style={styles.statsRow}>
        <StatCard icono="tower" label="Nodos" value={nodos?.length ?? 0} color={colors.primary} style={cardBasis(narrow, tiny)} />
        <StatCard icono="server" label="Dispositivos" value={dispositivos?.length ?? 0} color={colors.accent} style={cardBasis(narrow, tiny)} />
        <StatCard icono="radio" label="Enlaces activos" value={enlacesActivos} color="#7C3AED" style={cardBasis(narrow, tiny)} />
        <StatCard icono="clipboard" label="Reportes pendientes" value={reportesPendientes} color={colors.warning} style={cardBasis(narrow, tiny)} />
        <StatCard icono="user" label="Usuarios" value={usuarios?.length ?? 0} color={colors.textMuted} style={cardBasis(narrow, tiny)} />
      </View>

      {/* ── Mapa ────────────────────────────────────────────────────── */}
      <View style={styles.mapCard}>
        <View style={styles.mapHead}>
          <Text style={styles.sectionTitle}>Ubicación de nodos</Text>
          <Text style={styles.mapCount}>{enlaces?.length ?? 0} enlaces</Text>
        </View>
        <View style={[styles.mapBox, { height: narrow ? 260 : 420 }]}>
          <NodoMapa
            nodos={nodos ?? []}
            enlaces={enlaces ?? []}
            onSelectEnlace={(e) => setEnlaceSelId(e.id)}
            centro={centro}
          />
        </View>
        <Text style={styles.mapHint}>
          Marcadores: <Text style={{ color: '#188A42' }}>●</Text> Operativo ·{' '}
          <Text style={{ color: '#F59E0B' }}>●</Text> Mantenimiento ·{' '}
          <Text style={{ color: '#D93025' }}>●</Text> Falla
          {'\n'}Líneas: TX origen➜destino · RX destino➜origen (clic en la línea
          para ver emisor ➜ receptor)
        </Text>
      </View>
      {enlaceSel ? (
        <EnlaceOverlay
          enlace={enlaceSel}
          onCerrar={() => setEnlaceSelId(null)}
          onEliminar={eliminarEnlaceSel}
        />
      ) : null}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  scroll: { gap: spacing.xl, paddingBottom: spacing.xl },
  statsRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.md,
  },
  statCard: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  statIcon: {
    width: 40,
    height: 40,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  statValue: { fontSize: 24, fontWeight: '800', color: colors.text },
  statLabel: { fontSize: 12, color: colors.textMuted },
  statAccent: {
    position: 'absolute',
    top: 0,
    right: 0,
    width: 4,
    height: '100%',
    borderTopRightRadius: radius.lg,
    borderBottomRightRadius: radius.lg,
  },
  mapCard: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
  },
  mapHead: {
    flexDirection: 'row',
    alignItems: 'baseline',
    justifyContent: 'space-between',
    marginBottom: spacing.md,
    gap: spacing.md,
  },
  mapCount: { fontSize: 12, color: colors.textMuted },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text },
  mapBox: {
    width: '100%',
    borderRadius: radius.md,
    overflow: 'hidden',
  },
  mapHint: {
    marginTop: spacing.sm,
    fontSize: 12,
    color: colors.textMuted,
    textAlign: 'center',
  },
});
