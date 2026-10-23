import React from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet, useWindowDimensions } from "react-native";
import { posicionMenu } from '@compuzells/core';
import { TopologyIcon } from "./TopologyIcon";

interface Props {
  visible: boolean;
  x: number;
  y: number;
  onClose: () => void;
  onAddBuilding: () => void;
  onAddContainer: () => void;
  onAddDevice: () => void;
  /** Hasta este momento (Date.now()) el menú ignora los toques. */
  bloqueadoHasta?: number;
}

/** Menú flotante que aparece justo donde el usuario dio doble tap (o dejó
 * presionado) el lienzo en blanco, con las tres acciones de creación. */
export default function AddMenu({ visible, x, y, onClose, onAddBuilding, onAddContainer, onAddDevice, bloqueadoHasta = 0 }: Props) {
  const { width, height } = useWindowDimensions();
  // el toque que abrió el menú no puede elegir una opción ni cerrarlo
  const si = (accion: () => void) => () => { if (Date.now() >= bloqueadoHasta) accion(); };
  const punto = posicionMenu({ x, y }, { ancho: width, alto: height }, { ancho: 200, alto: 150 });
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <TouchableOpacity style={StyleSheet.absoluteFill} activeOpacity={1} onPress={si(onClose)}>
        <View style={[styles.menu, { left: punto.x, top: punto.y }]}>
          <TouchableOpacity style={styles.item} onPress={si(onAddBuilding)}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><TopologyIcon name="building" size={18} /><Text style={styles.itemText}>Agregar edificio</Text></View>
          </TouchableOpacity>
          <View style={styles.sep} />
          <TouchableOpacity style={styles.item} onPress={si(onAddContainer)}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}><TopologyIcon name="server" size={18} /><Text style={styles.itemText}>Agregar contenedor</Text></View>
          </TouchableOpacity>
          <View style={styles.sep} />
          <TouchableOpacity style={styles.item} onPress={si(onAddDevice)}>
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
