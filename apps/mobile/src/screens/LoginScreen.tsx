import React, { useState } from 'react';
import { KeyboardAvoidingView, Platform, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { Btn, ErrorHint, Field } from '../components/ui';
import { useAuthStore } from '../store/auth-store';

export function LoginScreen() {
  const login = useAuthStore((s) => s.login);
  const status = useAuthStore((s) => s.status);
  const error = useAuthStore((s) => s.error);
  const [email, setEmail] = useState('admin@compuzells.local');
  const [password, setPassword] = useState('CambiarMe123!');

  const entrar = async () => {
    try {
      await login(email.trim(), password);
    } catch {
      /* error ya guardado en el store */
    }
  };

  return (
    <KeyboardAvoidingView
      behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      style={styles.root}
    >
      <View style={styles.card}>
        <Text style={styles.brand}>COMPUZELLS</Text>
        <Text style={styles.subtitle}>
          Gestión de infraestructura RF — Acceso administrativo
        </Text>

        {error ? <ErrorHint mensaje={error} /> : null}

        <Field
          label="Correo"
          value={email}
          onChangeText={setEmail}
          autoCapitalize="none"
          autoComplete="email"
        />
        <Field
          label="Contraseña"
          value={password}
          onChangeText={setPassword}
          secureTextEntry
          onSubmitEditing={entrar}
        />

        <Btn
          label={status === 'loading' ? 'Ingresando…' : 'Iniciar sesión'}
          onPress={entrar}
          loading={status === 'loading'}
          style={{ marginTop: spacing.sm }}
        />
        <Text style={styles.hint}>
          Seed: admin@compuzells.local / CambiarMe123!
        </Text>
      </View>
    </KeyboardAvoidingView>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  card: {
    width: '100%',
    maxWidth: 420,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    padding: spacing.xl,
    ...Platform.select({
      web: { boxShadow: '0 8px 24px rgba(15,23,42,0.08)' },
      default: {},
    }),
  },
  brand: {
    fontSize: 24,
    fontWeight: '800',
    color: colors.primary,
    letterSpacing: 1,
  },
  subtitle: { fontSize: 13, color: colors.textMuted, marginBottom: spacing.xl },
  hint: {
    marginTop: spacing.lg,
    fontSize: 11,
    color: colors.textMuted,
    textAlign: 'center',
  },
});