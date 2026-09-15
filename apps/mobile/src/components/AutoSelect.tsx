import React, { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { colors, radius, spacing } from '../theme';
import { Field, ModalForm } from './ui';

/**
 * Campo de selección con búsqueda (autocomplete simple).
 * Útil para elegir nodos, equipos del catálogo, técnicos, etc.
 */
export function AutoSelect<T>({
  label,
  value,
  placeholder = 'Seleccionar…',
  options,
  getLabel,
  onSelect,
}: {
  label: string;
  value: T | null;
  placeholder?: string;
  options: T[];
  getLabel: (o: T) => string;
  onSelect: (o: T) => void;
}) {
  const [open, setOpen] = useState(false);
  const [q, setQ] = useState('');

  const filtered = options.filter((o) =>
    getLabel(o).toLowerCase().includes(q.toLowerCase()),
  );

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <Pressable style={styles.input} onPress={() => setOpen(true)}>
        <Text
          style={value ? styles.inputText : styles.inputPlaceholder}
          numberOfLines={1}
        >
          {value ? getLabel(value) : placeholder}
        </Text>
        <Text style={styles.chevron}>▾</Text>
      </Pressable>

      <ModalForm
        visible={open}
        onClose={() => setOpen(false)}
        title={label}
        width={460}
      >
        <Field label="Buscar" value={q} onChangeText={setQ} placeholder="Escribe para filtrar…" />
        <ScrollView style={{ maxHeight: 320 }}>
          {filtered.length === 0 ? (
            <Text style={styles.empty}>Sin resultados</Text>
          ) : (
            filtered.map((opcion) => (
              <Pressable
                key={getLabel(opcion)}
                style={({ pressed }) => [styles.option, pressed && { backgroundColor: '#F0F3F8' }]}
                onPress={() => {
                  onSelect(opcion);
                  setOpen(false);
                  setQ('');
                }}
              >
                <Text style={styles.optionText}>{getLabel(opcion)}</Text>
              </Pressable>
            ))
          )}
        </ScrollView>
      </ModalForm>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: spacing.lg },
  label: {
    fontSize: 13,
    fontWeight: '600',
    color: colors.textMuted,
    marginBottom: 6,
  },
  input: {
    borderWidth: 1,
    borderColor: colors.border,
    borderRadius: radius.md,
    paddingHorizontal: spacing.md,
    paddingVertical: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    backgroundColor: colors.surface,
  },
  inputText: { fontSize: 15, color: colors.text },
  inputPlaceholder: { fontSize: 15, color: colors.textMuted },
  chevron: { color: colors.textMuted, fontSize: 14 },
  empty: { color: colors.textMuted, padding: spacing.lg, textAlign: 'center' },
  option: {
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.md,
    borderBottomWidth: 1,
    borderBottomColor: '#EEF1F5',
  },
  optionText: { fontSize: 14, color: colors.text },
});