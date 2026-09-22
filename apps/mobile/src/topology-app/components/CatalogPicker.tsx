import React, { useState } from "react";
import { View, Text, TouchableOpacity, Modal, TextInput, StyleSheet, FlatList } from "react-native";
import { CatalogEntry } from "../types";
import { TopologyIcon } from "./TopologyIcon";
import { Plus } from "lucide-react-native";

interface Props {
  label: string;
  options: CatalogEntry[];
  value?: string; // id seleccionado
  onChange: (id: string) => void;
  /** Se llama cuando el usuario escribe un valor libre en "Otro".
   * Debe crear la entrada en el catálogo correspondiente y devolver su id. */
  onCreateOther: (label: string) => string;
  placeholder?: string;
}

/** Select con opción "Otro…" que abre un campo de texto libre. El valor
 * escrito se persiste en la tabla catálogo vía onCreateOther, así la
 * próxima vez aparece como opción normal (evita duplicar datos). */
export default function CatalogPicker({ label, options, value, onChange, onCreateOther, placeholder }: Props) {
  const [open, setOpen] = useState(false);
  const [showOther, setShowOther] = useState(false);
  const [otherText, setOtherText] = useState("");

  const selected = options.find((o) => o.id === value);

  return (
    <View style={styles.wrap}>
      <Text style={styles.label}>{label}</Text>
      <TouchableOpacity style={styles.field} onPress={() => setOpen(true)}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
          {selected?.icon ? <TopologyIcon name={selected.icon} size={18} /> : null}
          <Text style={selected ? styles.fieldText : styles.placeholder}>{selected?.label ?? placeholder ?? "Seleccionar…"}</Text>
        </View>
      </TouchableOpacity>

      <Modal visible={open} transparent animationType="fade" onRequestClose={() => setOpen(false)}>
        <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={() => setOpen(false)}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>{label}</Text>
            <FlatList
              data={options}
              keyExtractor={(i) => i.id}
              renderItem={({ item }) => (
                <TouchableOpacity
                  style={styles.option}
                  onPress={() => {
                    onChange(item.id);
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
            <TouchableOpacity
              style={styles.option}
              onPress={() => {
                setShowOther(true);
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
                <Plus size={18} color="#2563EB" />
                <Text style={[styles.optionText, { fontStyle: "italic" }]}>Otro…</Text>
              </View>
            </TouchableOpacity>
          </View>
        </TouchableOpacity>
      </Modal>

      <Modal visible={showOther} transparent animationType="fade" onRequestClose={() => setShowOther(false)}>
        <View style={styles.overlay}>
          <View style={styles.sheet}>
            <Text style={styles.sheetTitle}>Escribe el valor</Text>
            <TextInput
              style={styles.input}
              value={otherText}
              onChangeText={setOtherText}
              placeholder="Nuevo valor…"
              autoFocus
            />
            <View style={{ flexDirection: "row", justifyContent: "flex-end", gap: 12, marginTop: 12 }}>
              <TouchableOpacity onPress={() => setShowOther(false)}>
                <Text style={styles.cancel}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity
                onPress={() => {
                  if (!otherText.trim()) return;
                  const id = onCreateOther(otherText.trim());
                  onChange(id);
                  setOtherText("");
                  setShowOther(false);
                  setOpen(false);
                }}
              >
                <Text style={styles.save}>Guardar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { marginBottom: 14 },
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 4 },
  field: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 12,
    paddingVertical: 10,
    backgroundColor: "#fff",
  },
  fieldText: { color: "#111827", fontSize: 15 },
  placeholder: { color: "#9CA3AF", fontSize: 15 },
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: 24 },
  sheet: { backgroundColor: "#fff", borderRadius: 12, padding: 16, maxHeight: "70%" },
  sheetTitle: { fontSize: 16, fontWeight: "700", marginBottom: 8 },
  option: { paddingVertical: 12, borderBottomWidth: 1, borderBottomColor: "#F3F4F6" },
  optionText: { fontSize: 15, color: "#111827" },
  input: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 10, fontSize: 15 },
  cancel: { color: "#6B7280", fontSize: 15 },
  save: { color: "#2563EB", fontSize: 15, fontWeight: "700" },
});
