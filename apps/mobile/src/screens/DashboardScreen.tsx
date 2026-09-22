import { EquipoIcono } from '../components/EquipoIcono';
import React, { useMemo, useState } from 'react';
import { Platform, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, shadow, spacing } from '../theme';
import { useNodos } from '../api/resources';
import { useInstancias } from '../api/resources';
import { useEnlaces, useEnlaceMutations } from '../api/resources';
import { useReportes } from '../api/resources';
import { useUsuarios } from '../api/resources';
import { NodoMapa } from '../components/NodoMapa';
import { EnlaceOverlay } from '../components/EnlaceOverlay';
import { confirmar } from '../lib/confirm';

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
      <EquipoIcono valor={icono} color={color} size={28} />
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
  const { data: dispositivos } = useInstancias();
  const { data: enlaces } = useEnlaces();
  const { data: reportes } = useReportes();
  const { data: usuarios } = useUsuarios();
  const { eliminar: eliminarEnlace } = useEnlaceMutations();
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
        <StatCard icono="tower" label="Nodos" value={nodos?.length ?? 0} color={colors.primary} />
        <StatCard icono="server" label="Dispositivos" value={dispositivos?.length ?? 0} color={colors.accent} />
        <StatCard icono="radio" label="Enlaces activos" value={enlacesActivos} color="#7C3AED" />
        <StatCard icono="clipboard" label="Reportes pendientes" value={reportesPendientes} color={colors.warning} />
        <StatCard icono="user" label="Usuarios" value={usuarios?.length ?? 0} color={colors.textMuted} />
      </View>

      {/* ── Mapa ────────────────────────────────────────────────────── */}
      <View style={styles.mapCard}>
        <Text style={styles.sectionTitle}>Ubicación de nodos</Text>
        <View style={styles.mapBox}>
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
