import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Cable, CircleArrowOutUpRight, Info, Pencil, Plus, Server, Building2, Trash2 } from "lucide-react-native";

interface Action {
  label: string;
  icon?: "connections" | "info" | "release" | "edit" | "addContainer" | "addDevice" | "building" | "delete";
  onPress: () => void;
}

const actionIcons = {
  connections: Cable,
  info: Info,
  release: CircleArrowOutUpRight,
  edit: Pencil,
  addContainer: Server,
  addDevice: Plus,
  building: Building2,
  delete: Trash2,
};

interface Props {
  visible: boolean;
  title?: string;
  actions: Action[];
  onClose: () => void;
}

/** Hoja de acciones centrada, simple y multiplataforma (Alert.alert con
 * botones no se comporta igual en web, así que usamos un modal propio). */
export default function ActionSheetModal({ visible, title, actions, onClose }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={styles.overlay} activeOpacity={1} onPress={onClose}>
        <View style={styles.sheet}>
          {!!title && <Text style={styles.title}>{title}</Text>}
          {actions.map((a, i) => (
            <TouchableOpacity
              key={i}
              style={styles.item}
              onPress={() => {
                onClose();
                a.onPress();
              }}
            >
              <View style={{ flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 8 }}>
                {a.icon ? React.createElement(actionIcons[a.icon], { size: 18, color: "#2563EB" }) : null}
                <Text style={styles.itemText}>{a.label}</Text>
              </View>
            </TouchableOpacity>
          ))}
          <TouchableOpacity style={styles.cancel} onPress={onClose}>
            <Text style={styles.cancelText}>Cancelar</Text>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.4)", justifyContent: "center", padding: 32, zIndex: 120, elevation: 24 },
  sheet: { backgroundColor: "#fff", borderRadius: 14, paddingVertical: 6, overflow: "hidden", zIndex: 121, elevation: 25 },
  title: { fontSize: 13, color: "#6B7280", textAlign: "center", paddingVertical: 10 },
  item: { paddingVertical: 14, paddingHorizontal: 16, borderTopWidth: 1, borderTopColor: "#F3F4F6" },
  itemText: { fontSize: 15, color: "#111827", textAlign: "center", fontWeight: "600" },
  cancel: { paddingVertical: 14, borderTopWidth: 6, borderTopColor: "#F3F4F6" },
  cancelText: { fontSize: 15, color: "#DC2626", textAlign: "center", fontWeight: "700" },
});
