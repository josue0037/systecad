import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";

export interface DialogButton {
  label: string;
  onPress: () => void;
  /** "cancel" lo pinta neutro, "primary" azul y "destructive" rojo */
  style?: "cancel" | "primary" | "destructive";
}

interface Props {
  visible: boolean;
  title?: string;
  message?: string;
  buttons: DialogButton[];
  onClose: () => void;
}

/** Diálogo de confirmación multiplataforma (funciona igual en web, iOS y
 *  Android, a diferencia de Alert.alert). Cada botón cierra el modal y
 *  ejecuta su acción. */
export default function ConfirmDialog({ visible, title, message, buttons, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.dialog}>
          {!!title && <Text style={styles.title}>{title}</Text>}
          {!!message && <Text style={styles.message}>{message}</Text>}
          {buttons.map((b, i) => (
            <TouchableOpacity
              key={i}
              style={styles.item}
              onPress={() => {
                onClose();
                b.onPress();
              }}
            >
              <Text
                style={[
                  styles.itemText,
                  b.style === "primary" && styles.itemPrimary,
                  b.style === "destructive" && styles.itemDestructive,
                  b.style === "cancel" && styles.itemCancel,
                ]}
              >
                {b.label}
              </Text>
            </TouchableOpacity>
          ))}
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 28 },
  dialog: { backgroundColor: "#fff", borderRadius: 14, paddingVertical: 8, overflow: "hidden" },
  title: { fontSize: 17, fontWeight: "800", color: "#111827", textAlign: "center", paddingHorizontal: 16, paddingTop: 12 },
  message: { fontSize: 14, color: "#4B5563", textAlign: "center", paddingHorizontal: 16, paddingTop: 6, paddingBottom: 12 },
  item: { paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: "#F3F4F6" },
  itemText: { fontSize: 15, color: "#111827", textAlign: "center", fontWeight: "600" },
  itemPrimary: { color: "#2563EB" },
  itemDestructive: { color: "#DC2626" },
  itemCancel: { color: "#6B7280" },
});
