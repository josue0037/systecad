import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet, ScrollView, KeyboardAvoidingView, Platform } from "react-native";

interface Props {
  visible: boolean;
  title: string;
  onClose: () => void;
  onSave?: () => void;
  onDelete?: () => void;
  children: React.ReactNode;
  /** Se queda fija entre el encabezado y el contenido que se desplaza. */
  fijo?: React.ReactNode;
  saveLabel?: string;
  saving?: boolean;
}

export default function FormModal({ visible, title, onClose, onSave, onDelete, children, fijo, saveLabel = "Guardar", saving = false }: Props) {
  return (
    <Modal visible={visible} animationType="slide" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.header}>
          <TouchableOpacity onPress={onClose}>
            <Text style={styles.cancel}>Cancelar</Text>
          </TouchableOpacity>
          <Text style={styles.title}>{title}</Text>
          {onSave ? <TouchableOpacity disabled={saving} accessibilityState={{ disabled: saving }} onPress={onSave}>
            <Text style={styles.save}>{saving ? "Guardando…" : saveLabel}</Text>
          </TouchableOpacity> : <View style={{ width: 64 }} />}
        </View>
        {fijo}
        <ScrollView style={styles.body} contentContainerStyle={{ paddingBottom: 40 }}>
          {children}
          {onDelete && (
            <TouchableOpacity style={styles.deleteBtn} onPress={onDelete}>
              <Text style={styles.deleteText}>Eliminar</Text>
            </TouchableOpacity>
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 54,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  title: { fontSize: 16, fontWeight: "700", color: "#111827" },
  cancel: { fontSize: 15, color: "#6B7280" },
  save: { fontSize: 15, color: "#2563EB", fontWeight: "700" },
  body: { flex: 1, backgroundColor: "#F9FAFB", padding: 16 },
  deleteBtn: { marginTop: 24, padding: 14, alignItems: "center" },
  deleteText: { color: "#DC2626", fontWeight: "700", fontSize: 15 },
});
