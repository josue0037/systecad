import { EquipoIcono } from './EquipoIcono';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View, useWindowDimensions } from 'react-native';
import { colors, spacing } from '../theme';
import { useAuthStore } from '../store/auth-store';
import { etiqueta } from '../lib/labels';

export type Seccion =
  | 'catalogo'
  | 'dashboard'
  | 'nodos'
  | 'enlaces'
  | 'reportes'
  | 'usuarios'
  | 'estructura';

const ITEMS: { id: Seccion; icono: string; label: string }[] = [
  { id: 'dashboard', icono: 'chart', label: 'Tablero' },
  { id: 'nodos', icono: 'tower', label: 'Nodos y Mapa' },
  { id: 'catalogo', icono: 'server', label: 'Catálogo general' },
  { id: 'enlaces', icono: 'radio', label: 'Enlaces RF' },
  { id: 'reportes', icono: 'clipboard', label: 'Reportes' },
  { id: 'usuarios', icono: 'user', label: 'Usuarios' },
];

const TITULOS: Record<Seccion, string> = {
  catalogo: 'Catálogo general',
  dashboard: 'Tablero',
  nodos: 'Nodos y Mapa',
  enlaces: 'Enlaces RF',
  reportes: 'Reportes',
  usuarios: 'Usuarios',
  estructura: 'Estructura del nodo',
};

export function Layout({
  seccion,
  onSeccion,
  children,
}: {
  seccion: Seccion;
  onSeccion: (s: Seccion) => void;
  children: React.ReactNode;
}) {
  const compact = useWindowDimensions().width < 768;
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  return (
    <View style={styles.root}>
      <View style={[styles.sidebar, compact && { width: 64 }]}>
        <View style={[styles.brandBox, compact && { paddingHorizontal: 8, alignItems: "center" }]}>
          <Text accessibilityLabel="Compuzells" style={styles.brand}>{compact ? "C" : "COMPUZELLS"}</Text>
          {!compact && <Text style={styles.brandSub}>Gestión de infraestructura RF</Text>}
        </View>

        <ScrollView style={{ flex: 1 }}>
          {ITEMS.map((item) => {
            const active =
              item.id === seccion ||
              // El lienzo de estructura pertenece a "Nodos y Mapa"
              (item.id === 'nodos' && seccion === 'estructura');
            return (
              <Pressable
                key={item.id}
                accessibilityLabel={item.label}
                onPress={() => onSeccion(item.id)}
                style={({ pressed }) => [
                  styles.navItem,
                  active && styles.navItemActive,
                  compact && { paddingHorizontal: 18 },
                  pressed && { opacity: 0.8 },
                ]}
              >
                <EquipoIcono valor={item.icono} color={active ? '#2dd4bf' : '#8FA3BC'} />
                <Text
                  style={[compact && { display: "none" }, styles.navLabel, active && styles.navLabelActive]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={[styles.userBox, compact && { paddingHorizontal: 8, flexDirection: "column" }]}>
          <View style={styles.userAvatar}>
            <Text style={styles.userAvatarText}>
              {(user?.email ?? '?')[0]?.toUpperCase()}
            </Text>
          </View>
          <View style={[{ flex: 1 }, compact && { display: "none" }]}>
            <Text style={styles.userName} numberOfLines={1}>
              {user?.email}
            </Text>
            <Text style={styles.userRol}>
              {etiqueta(user?.rol ?? '')}
            </Text>
          </View>
          <Pressable onPress={logout} hitSlop={10}>
            <Text style={styles.logout}>Salir</Text>
          </Pressable>
        </View>
      </View>

      <View style={[styles.content, compact && { padding: spacing.md, paddingTop: spacing.lg }]}>
        <View style={styles.contentHeader}>
          <Text style={styles.contentTitle}>{TITULOS[seccion]}</Text>
        </View>
        {children}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    flexDirection: 'row',
    backgroundColor: colors.bg,
  },
  sidebar: {
    width: 260,
    backgroundColor: '#0F1B2D',
    paddingVertical: spacing.xl,
    display: 'flex',
    flexDirection: 'column',
  },
  brandBox: { paddingHorizontal: spacing.xl, marginBottom: spacing.xl },
  brand: { color: colors.white, fontSize: 18, fontWeight: '800', letterSpacing: 1 },
  brandSub: { color: '#8FA3BC', fontSize: 11, marginTop: 2 },
  navItem: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderLeftWidth: 3,
    borderLeftColor: 'transparent',
  },
  navItemActive: {
    backgroundColor: 'rgba(255,255,255,0.06)',
    borderLeftColor: '#2dd4bf',
  },
  navIcon: { fontSize: 16, width: 24, textAlign: 'center' },
  navLabel: { color: '#C7D3E2', fontSize: 14, fontWeight: '500' },
  navLabelActive: { color: '#2dd4bf', fontWeight: '700' },
  userBox: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderTopWidth: 1,
    borderTopColor: '#1E2E44',
    paddingHorizontal: spacing.xl,
    paddingTop: spacing.lg,
    marginTop: spacing.lg,
  },
  userAvatar: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  userAvatarText: { color: colors.text, fontWeight: '800' },
  userName: { color: colors.white, fontSize: 13, fontWeight: '600' },
  userRol: { color: '#8FA3BC', fontSize: 11 },
  logout: { color: colors.accent, fontSize: 12, fontWeight: '700' },
  content: {
    minWidth: 0,
    minHeight: 0,
    flex: 1,
    padding: spacing.lg,
  },
  contentHeader: { marginBottom: spacing.lg, paddingBottom: spacing.lg, borderBottomWidth: 1, borderBottomColor: colors.border },
  contentTitle: { fontSize: 16, fontWeight: '800', color: colors.text },
});
