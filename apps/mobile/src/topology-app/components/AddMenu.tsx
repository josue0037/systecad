import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { TopologyIcon } from "./TopologyIcon";

interface Props {
  visible: boolean;
  x: number;
  y: number;
  onClose: () => void;
  onAddBuilding: () => void;
  onAddContainer: () => void;
  onAddDevice: () => void;
}

/** Menú flotante que aparece justo donde el usuario dio doble tap en el
 * lienzo en blanco, con las tres acciones de creación. */
export default function AddMenu({ visible, x, y, onClose, onAddBuilding, onAddContainer, onAddDevice }: Props) {
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={onClose}>
        <View style={[styles.menu, { left: Math.max(8, x - 90), top: Math.max(8, y - 20) }]}>
          <TouchableOpacity style={styles.item} onPress={onAddBuilding}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><TopologyIcon name="building" size={18} /><Text style={styles.itemText}>Agregar edificio</Text></View>
          </TouchableOpacity>
          <View style={styles.sep} />
          <TouchableOpacity style={styles.item} onPress={onAddContainer}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><TopologyIcon name="server" size={18} /><Text style={styles.itemText}>Agregar contenedor</Text></View>
          </TouchableOpacity>
          <View style={styles.sep} />
          <TouchableOpacity style={styles.item} onPress={onAddDevice}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><TopologyIcon name="cable" size={18} /><Text style={styles.itemText}>Agregar dispositivo</Text></View>
          </TouchableOpacity>
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const styles = StyleSheet.create({
  menu: {
    position: "absolute",
    width: 200,
    backgroundColor: "#fff",
    borderRadius: 10,
    paddingVertical: 4,
    shadowColor: "#000",
    shadowOpacity: 0.25,
    shadowRadius: 8,
    shadowOffset: { width: 0, height: 4 },
    elevation: 6,
  },
  item: { paddingVertical: 12, paddingHorizontal: 14 },
  itemText: { fontSize: 15, color: "#111827" },
  sep: { height: 1, backgroundColor: "#F3F4F6" },
});
