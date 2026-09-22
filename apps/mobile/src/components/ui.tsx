import { EquipoIcono } from './EquipoIcono';
import React from 'react';
import {
  ActivityIndicator,
  DimensionValue,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TextInputProps,
  View,
} from 'react-native';
import { colors, radius, shadow, spacing } from '../theme';
import { etiqueta } from '../lib/labels';

// ---------------------------------------------------------------------------
// Btn
// ---------------------------------------------------------------------------
export function Btn({
  label,
  onPress,
  variant = 'primary',
  disabled,
  loading,
  style,
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'danger' | 'ghost';
  disabled?: boolean;
  loading?: boolean;
  style?: object;
}) {
  const bg =
    variant === 'primary'
      ? colors.primary
      : variant === 'danger'
        ? colors.danger
        : variant === 'ghost'
          ? 'transparent'
          : colors.surface;
  const fg =
    variant === 'ghost'
      ? colors.primary
      : variant === 'secondary'
        ? colors.primary
        : colors.white;

  return (
    <Pressable
      onPress={onPress}
      disabled={disabled || loading}
      style={({ pressed }) => [
        styles.btn,
        { backgroundColor: bg },
        variant === 'secondary' && {
          borderWidth: 1,
          borderColor: colors.border,
        },
        variant === 'ghost' && { paddingHorizontal: spacing.sm },
        (disabled || loading) && styles.btnDisabled,
        pressed && { opacity: 0.85 },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={fg} size="small" />
      ) : (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            {/Editar|Eliminar|Cerrar/.test(label) ? <EquipoIcono valor={label.includes('Eliminar') ? 'trash' : label.includes('Editar') ? 'edit' : 'close'} size={16} color={fg} /> : null}
            <Text style={[styles.btnText, { color: fg }]}>{label.replace(/^[✏✕]\s*/, '')}</Text>
          </View>
      )}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Field (label + input)
// ---------------------------------------------------------------------------
export function Field({
  label,
  value,
  onChangeText,
  placeholder,
  style,
  ...rest
}: {
  label: string;
  value: string;
  onChangeText: (t: string) => void;
  placeholder?: string;
  style?: object;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'placeholder'>) {
  return (
    <View style={[styles.field, style]}>
      <Text style={styles.fieldLabel}>{label}</Text>
      <TextInput
        style={styles.fieldInput}
        value={value}
        onChangeText={onChangeText}
        placeholder={placeholder}
        placeholderTextColor={colors.textMuted}
        {...rest}
      />
    </View>
  );
}

// ---------------------------------------------------------------------------
// SelectPills — selector de opciones enum (funciona web y native)
// ---------------------------------------------------------------------------
export function SelectPills<T extends string>({
  label,
  options,
  optionLabels,
  value,
  onChange,
}: {
  label?: string;
  options: readonly T[];
  optionLabels?: Record<string, string>;
  value: T | null;
  onChange: (v: T) => void;
}) {
  return (
    <View style={styles.field}>
      {label ? <Text style={styles.fieldLabel}>{label}</Text> : null}
      <View style={styles.pillRow}>
        {options.map((opt) => {
          const selected = opt === value;
          return (
            <Pressable
              key={opt}
              onPress={() => onChange(opt)}
              style={[
                styles.pill,
                selected && { backgroundColor: colors.primary },
              ]}
            >
              <Text
                style={[
                  styles.pillText,
                  selected && { color: colors.white },
                ]}
              >
                {optionLabels?.[opt] ?? etiqueta(opt)}
              </Text>
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Badge
// ---------------------------------------------------------------------------
export function Badge({
  valor,
  color,
  text,
}: {
  valor?: string | null;
  color?: string;
  text?: string;
}) {
  const bg = color ? `${color}22` : '#00000012';
  const fg = color ?? colors.textMuted;
  return (
    <View style={[styles.badge, { backgroundColor: bg }]}>
      <Text style={[styles.badgeText, { color: fg }]}>
        {text ?? etiqueta(valor)}
      </Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Card
// ---------------------------------------------------------------------------
export function Card({
  children,
  style,
}: {
  children: React.ReactNode;
  style?: object;
}) {
  return <View style={[styles.card, style]}>{children}</View>;
}

// ---------------------------------------------------------------------------
// PageHeader
// ---------------------------------------------------------------------------
export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string;
  actions?: React.ReactNode;
}) {
  return (
    <View style={styles.pageHeader}>
      <View style={{ flex: 1 }}>
        <Text style={styles.pageTitle}>{title}</Text>
        {subtitle ? (
          <Text style={styles.pageSubtitle}>{subtitle}</Text>
        ) : null}
      </View>
      {actions ? (
        <View style={styles.pageActions}>{actions}</View>
      ) : null}
    </View>
  );
}

// ---------------------------------------------------------------------------
// ModalForm — overlay de formulario (web y native)
// ---------------------------------------------------------------------------
export function ModalForm({
  visible,
  onClose,
  title,
  children,
  width = 520,
  contained = false,
}: {
  visible: boolean;
  onClose: () => void;
  title: string;
  children: React.ReactNode;
  width?: number;
  contained?: boolean;
}) {
  return (
    <ModalHost visible={visible} onClose={onClose} contained={contained}>
      <View style={styles.modalOverlay}>
        <Pressable style={StyleSheet.absoluteFill} onPress={onClose} />
        <View style={[styles.modalCard, { maxWidth: width }]}>
          <View style={styles.modalHeader}>
            <Text style={styles.modalTitle}>{title}</Text>
            <Pressable onPress={onClose} hitSlop={10}>
              <EquipoIcono valor="close" />
            </Pressable>
          </View>
          <ScrollView keyboardShouldPersistTaps="handled">
            <View style={styles.modalBody}>{children}</View>
          </ScrollView>
        </View>
      </View>
    </ModalHost>
  );
}

// ---------------------------------------------------------------------------
// Estados vacíos / error / carga
// ---------------------------------------------------------------------------
export function Loader({ label = 'Cargando…' }: { label?: string }) {
  return (
    <View style={styles.centerBox}>
      <ActivityIndicator size="large" color={colors.primary} />
      <Text style={styles.mutedText}>{label}</Text>
    </View>
  );
}

export function EmptyState({ texto }: { texto: string }) {
  return (
    <View style={styles.centerBox}>
      <Text style={styles.mutedText}>{texto}</Text>
    </View>
  );
}

export function ErrorHint({ mensaje }: { mensaje: string }) {
  return (
    <View style={styles.errorHint}>
      <Text style={styles.errorHintText}>{mensaje}</Text>
    </View>
  );
}

// ---------------------------------------------------------------------------
// Tabla simple (web-friendly): cabecera + filas
// ---------------------------------------------------------------------------
export function DataTable({
  columnas,
  children,
  empty = 'Sin datos',
}: {
  columnas: string[];
  children: React.ReactNode;
  empty?: string;
}) {
  const hasRows = React.Children.count(children) > 0;
  return (
    <Card style={{ padding: 0, overflow: 'hidden' }}>
      <View style={styles.tableHead}>
        {columnas.map((c) => (
          <Text key={c} style={styles.tableHeadText}>
            {c}
          </Text>
        ))}
      </View>
      {hasRows ? children : <EmptyState texto={empty} />}
    </Card>
  );
}

export function TableRow({
  columnaW,
  children,
  onPress,
}: {
  columnaW: DimensionValue[];
  children: React.ReactNode;
  onPress?: () => void;
}) {
  return (
    <Pressable
      style={({ pressed }) => [styles.tableRow, pressed && { backgroundColor: '#F0F3F8' }]}
      onPress={onPress}
    >
      {React.Children.map(children, (child, i) => (
        <View
          key={i}
          style={{
            width: (columnaW[i] as DimensionValue) ?? 'auto',
            paddingHorizontal: spacing.md,
          }}
        >
          {child}
        </View>
      ))}
    </Pressable>
  );
}

// ---------------------------------------------------------------------------
// Styles
// ---------------------------------------------------------------------------
const styles = StyleSheet.create({
  btn: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xl,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
    minHeight: 44,
  },
  btnDisabled: { opacity: 0.6 },
  btnText: { fontWeight: '700', fontSize: 15 },
  field: { marginBottom: spacing.lg },
  fieldLabel: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: 6,
  },
  fieldInput: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    fontSize: 15,
    backgroundColor: colors.surface,
    color: colors.text,
  },
  pillRow: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  pill: {
    paddingHorizontal: spacing.md,
    paddingVertical: 6,
    borderRadius: 999,
    borderWidth: 1,
    borderColor: colors.border,
    backgroundColor: colors.surface,
  },
  pillText: { fontSize: 13, color: colors.text },
  badge: {
    paddingHorizontal: spacing.sm + 2,
    paddingVertical: 3,
    borderRadius: radius.sm,
    alignSelf: 'flex-start',
  },
  badgeText: { fontSize: 12, fontWeight: '600' },
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    ...shadow,
  },
  pageHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    marginBottom: spacing.xl,
    gap: spacing.lg,
  },
  pageTitle: { fontSize: 22, fontWeight: '700', color: colors.text },
  pageSubtitle: { fontSize: 14, color: colors.textMuted, marginTop: 2 },
  pageActions: { flexDirection: 'row', gap: spacing.sm },
  modalOverlay: {
    flex: 1,
    backgroundColor: 'rgba(10,18,30,0.5)',
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
  },
  modalCard: {
    width: '100%',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    maxHeight: '88%',
  },
  modalHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'center',
    padding: spacing.lg,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  modalTitle: { fontSize: 17, fontWeight: '700', color: colors.text },
  modalClose: { fontSize: 16, color: colors.textMuted, paddingHorizontal: 4 },
  modalBody: { padding: spacing.lg },
  centerBox: {
    padding: spacing.xl,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
  },
  mutedText: { color: colors.textMuted, fontSize: 14 },
  errorHint: {
    backgroundColor: `${colors.danger}12`,
    padding: spacing.md,
    borderRadius: radius.md,
    marginBottom: spacing.lg,
  },
  errorHintText: { color: colors.danger, fontSize: 13, fontWeight: '600' },
  tableHead: {
    flexDirection: 'row',
    backgroundColor: '#F7F9FC',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
  },
  tableHeadText: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.textMuted,
    textTransform: 'uppercase',
    letterSpacing: 0.5,
    paddingHorizontal: spacing.md,
  },
  tableRow: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingVertical: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1F5',
  },
});
function ModalHost({ visible, onClose, contained, children }: { visible: boolean; onClose: () => void; contained: boolean; children: React.ReactNode }) {
  if (!visible) return null;
  if (contained) return <View style={[StyleSheet.absoluteFill, { zIndex: 5000, overflow: 'hidden' }]}>{children}</View>;
  return <Modal visible transparent animationType="fade" onRequestClose={onClose}>{children}</Modal>;
}
