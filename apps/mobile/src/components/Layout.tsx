import { EquipoIcono } from './EquipoIcono';
import React from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, spacing } from '../theme';
import { useAuthStore } from '../store/auth-store';
import { etiqueta } from '../lib/labels';

export type Seccion =
  | 'dashboard'
  | 'nodos'
  | 'enlaces'
  | 'reportes'
  | 'usuarios'
  | 'estructura';

const ITEMS: { id: Seccion; icono: string; label: string }[] = [
  { id: 'dashboard', icono: 'chart', label: 'Tablero' },
  { id: 'nodos', icono: 'tower', label: 'Nodos y Mapa' },
  { id: 'enlaces', icono: 'radio', label: 'Enlaces RF' },
  { id: 'reportes', icono: 'clipboard', label: 'Reportes' },
  { id: 'usuarios', icono: 'user', label: 'Usuarios' },
];

const TITULOS: Record<Seccion, string> = {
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
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);

  return (
    <View style={styles.root}>
      <View style={styles.sidebar}>
        <View style={styles.brandBox}>
          <Text style={styles.brand}>COMPUZELLS</Text>
          <Text style={styles.brandSub}>Gestión de infraestructura RF</Text>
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
                onPress={() => onSeccion(item.id)}
                style={[styles.navItem, active && styles.navItemActive]}
              >
                <EquipoIcono valor={item.icono} color={active ? '#2dd4bf' : '#cbd5e1'} />
                <Text
                  style={[styles.navLabel, active && { color: colors.primary }]}
                >
                  {item.label}
                </Text>
              </Pressable>
            );
          })}
        </ScrollView>

        <View style={styles.userBox}>
          <View style={styles.userAvatar}>
            <Text style={styles.userAvatarText}>
              {(user?.email ?? '?')[0]?.toUpperCase()}
            </Text>
          </View>
          <View style={{ flex: 1 }}>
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

      <View style={styles.content}>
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
    borderLeftColor: colors.accent,
  },
  navIcon: { fontSize: 16, width: 24, textAlign: 'center' },
  navLabel: { color: '#C7D3E2', fontSize: 14, fontWeight: '500' },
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
    flex: 1,
    padding: spacing.xl,
  },
  contentHeader: { marginBottom: spacing.lg },
  contentTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
});
