import React, { useState } from "react";
import { View, Text, TouchableOpacity, Modal, StyleSheet, FlatList } from "react-native";
import { TopologyIcon } from "./TopologyIcon";

interface Option {
  id: string;
  label: string;
  icon?: string;
}

interface Props {
  label: string;
  options: Option[];
  value?: string; // undefined = "Ninguno"
  onChange: (id: string | undefined) => void;
  noneLabel?: string;
  disabled?: boolean;
}

/** Selector plano para asignar (o quitar) el padre de un elemento: en qué
 * edificio vive un contenedor/dispositivo, o en qué contenedor vive un
 * dispositivo. Incluye siempre la opción "Ninguno" para dejarlo suelto en
 * el lienzo. */
export default function SimplePicker({ label, options, value, onChange, noneLabel = "Ninguno (suelto en el lienzo)", disabled }: Props) {
  const [open, setOpen] = useState(false);
  const selected = options.find((o) => o.id === value);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={[styles.field, disabled && styles.fieldDisabled]} onPress={() => !disabled && setOpen(true)} disabled={disabled}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {selected?.icon ? <TopologyIcon name={selected.icon} size={18} /> : null}
          <Text style={selected ? styles.fieldText : styles.placeholder}>{selected?.label ?? noneLabel}</Text>
        </View>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{label}</Text>
            <FlatList
              data={[{ id: "__none__", label: noneLabel } as Option, ...options]}
              keyExtractor={(i) => i.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.option}
                  onPress={() => {
                    onChange(item.id === "__none__" ? undefined : item.id);
                    setOpen(false);
                  }}
                >
                  <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                    {item.icon ? <TopologyIcon name={item.icon} size={18} /> : null}
                    <Text style={styles.optionText}>{item.label}</Text>
                  </View>
                </TouchableOpacity>
              )}
            />
          </View>
        </TouchableOpacity>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 4 },
  field: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, backgroundColor: "#fff" },
  fieldDisabled: { backgroundColor: "#F3F4F6" },
  fieldText: { color: "#111827", fontSize: 15 },
  placeholder: { color: "#9CA3AF", fontSize: 15 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: 24 },
  sheet: { backgroundColor: "#fff", borderRadius: 12, padding: 16, maxHeight: "70%" },
  sheetTitle: { fontSize: 16, fontWeight: "700", marginBottom: 8 },
  option: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  optionText: { fontSize: 15, color: "#111827" },
});
