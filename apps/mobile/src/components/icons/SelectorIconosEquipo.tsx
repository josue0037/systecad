import React from 'react';
import { Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { IconoEquipo } from './IconoEquipo';
import { ICONOS_EQUIPO, esUrlSvgPersonalizado } from './catalogo-iconos';

export interface SelectorIconosEquipoProps {
  value?: string | null;
  onChange: (value: string) => void;
  label?: string;
  disabled?: boolean;
}

/** Selector reutilizable para plantillas de equipo, sin emojis ni markup SVG inline. */
export function SelectorIconosEquipo({ value, onChange, label = 'Icono del equipo', disabled = false }: SelectorIconosEquipoProps) {
  const personalizado = !!value && !ICONOS_EQUIPO.some((icono) => icono.clave === value);
  return <View style={[styles.root, disabled && styles.disabled]}>
    <Text style={styles.label}>{label}</Text>
    <View style={styles.grid}>
      {ICONOS_EQUIPO.map(({ clave, nombre }) => {
        const seleccionado = value === clave;
        return <Pressable key={clave} disabled={disabled} accessibilityRole="button" accessibilityLabel={nombre} onPress={() => onChange(clave)} style={[styles.option, seleccionado && styles.selected]}>
          <IconoEquipo valor={clave} size={24} color={seleccionado ? '#0f766e' : '#334155'} />
          <Text style={styles.optionText}>{nombre}</Text>
        </Pressable>;
      })}
    </View>
    <TextInput
      value={personalizado ? value ?? '' : ''}
      editable={!disabled}
      onChangeText={(text) => onChange(text)}
      placeholder="URL HTTPS de un SVG personalizado"
      autoCapitalize="none"
      autoCorrect={false}
      accessibilityLabel="URL de SVG personalizado"
      style={[styles.input, personalizado && !esUrlSvgPersonalizado(value) && styles.invalid]}
    />
    {personalizado && !esUrlSvgPersonalizado(value) ? <Text style={styles.error}>Usa una URL HTTPS que termine en .svg.</Text> : null}
    {personalizado && esUrlSvgPersonalizado(value) ? <IconoEquipo valor={value} size={32} accessibilityLabel="Vista previa del icono personalizado" /> : null}
  </View>;
}

const styles = StyleSheet.create({
  root: { gap: 8 },
  disabled: { opacity: 0.5 },
  label: { color: '#334155', fontSize: 13, fontWeight: '600' },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  option: { alignItems: 'center', borderColor: '#CBD5E1', borderRadius: 8, borderWidth: 1, gap: 4, minWidth: 76, paddingHorizontal: 8, paddingVertical: 8 },
  selected: { backgroundColor: '#F0FDFA', borderColor: '#0F766E', borderWidth: 2 },
  optionText: { color: '#334155', fontSize: 11 },
  input: { borderColor: '#CBD5E1', borderRadius: 8, borderWidth: 1, minHeight: 40, paddingHorizontal: 10 },
  invalid: { borderColor: '#DC2626' },
  error: { color: '#B91C1C', fontSize: 11 },
});
