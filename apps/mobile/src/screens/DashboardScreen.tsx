import React from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow, spacing } from '../theme';
import { useNodos } from '../api/resources';
import { useCatalogo } from '../api/resources';
import { useEnlaces } from '../api/resources';
import { useReportes } from '../api/resources';
import { useUsuarios } from '../api/resources';
import { NodoMapa } from '../components/NodoMapa';

function StatCard({
  icono,
  label,
  value,
  color,
}: {
  icono: string;
  label: string;
  value: number;
  color?: string;
}) {
  return (
    <View style={styles.statCard}>
      <Text style={styles.statIcon}>{icono}</Text>
      <View style={{ flex: 1 }}>
        <Text style={styles.statValue}>{value}</Text>
        <Text style={styles.statLabel}>{label}</Text>
      </View>
      {color ? (
        <View style={[styles.statAccent, { backgroundColor: color }]} />
      ) : null}
    </View>
  );
}

export function DashboardScreen() {
  const { data: nodos } = useNodos();
  const { data: catalogo } = useCatalogo();
  const { data: enlaces } = useEnlaces();
  const { data: reportes } = useReportes();
  const { data: usuarios } = useUsuarios();

  const reportesPendientes = (reportes ?? []).filter(
    (r) => r.estadoReporte === 'EN_REVISION' || r.estadoReporte === 'PENDIENTE',
  ).length;
  const enlacesActivos = (enlaces ?? []).filter(
    (e) => e.estadoEnlace === 'ACTIVO',
  ).length;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.scroll}>
      {/* ── Estadísticas ────────────────────────────────────────────── */}
      <View style={styles.statsRow}>
        <StatCard icono="🗼" label="Nodos" value={nodos?.length ?? 0} color={colors.primary} />
        <StatCard icono="📦" label="Catálogo" value={catalogo?.length ?? 0} color={colors.accent} />
        <StatCard icono="📡" label="Enlaces activos" value={enlacesActivos} color="#7C3AED" />
        <StatCard icono="📋" label="Reportes pendientes" value={reportesPendientes} color={colors.warning} />
        <StatCard icono="👤" label="Usuarios" value={usuarios?.length ?? 0} color={colors.textMuted} />
      </View>

      {/* ── Mapa ────────────────────────────────────────────────────── */}
      <View style={styles.mapCard}>
        <Text style={styles.sectionTitle}>📍 Ubicación de nodos</Text>
        <View style={styles.mapBox}>
          <NodoMapa
            nodos={nodos ?? []}
            centro={{ lat: 19.4326, lng: -99.1332 }}
          />
        </View>
        <Text style={styles.mapHint}>
          Marcadores: <Text style={{ color: '#188A42' }}>●</Text> Operativo ·{' '}
          <Text style={{ color: '#F59E0B' }}>●</Text> Mantenimiento ·{' '}
          <Text style={{ color: '#D93025' }}>●</Text> Falla
        </Text>
      </View>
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
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.lg,
    minWidth: 180,
    flex: 1,
    borderWidth: 1,
    borderColor: colors.border,
    ...shadow,
    overflow: 'hidden',
  },
  statIcon: { fontSize: 22, marginRight: spacing.md },
  statValue: { fontSize: 22, fontWeight: '800', color: colors.text },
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
    ...shadow,
  },
  sectionTitle: { fontSize: 15, fontWeight: '700', color: colors.text, marginBottom: spacing.md },
  mapBox: {
    width: '100%',
    height: Platform.OS === 'web' ? 420 : 200,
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