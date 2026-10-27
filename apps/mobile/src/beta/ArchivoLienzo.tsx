import React from "react";
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Download, Upload, X } from "lucide-react-native";

interface Props {
  visible: boolean;
  /** Hay un nodo de campo abierto: importar crea un nodo nuevo en lugar de reemplazar. */
  campo?: boolean;
  onExportar: () => void;
  onImportar: () => void;
  onCerrar: () => void;
}

/** Botón Archivo: exportar la topología a un .json o importar uno exportado. */
export default function ArchivoLienzo({ visible, campo, onExportar, onImportar, onCerrar }: Props) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    <Pressable style={styles.fondo} onPress={onCerrar} accessibilityLabel="Cerrar">
      <Pressable style={styles.tarjeta} testID="archivo-lienzo" onPress={() => { /* que el toque no cierre */ }}>
        <View style={styles.encabezado}>
          <Text style={styles.titulo}>Archivo</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar}>
            <X size={18} color="#374151" />
          </TouchableOpacity>
        </View>
        <TouchableOpacity onPress={onExportar} accessibilityRole="button" testID="archivo-exportar" style={styles.opcion}>
          <Download size={20} color="#1D4ED8" />
          <View style={{ flex: 1 }}>
            <Text style={styles.opcionTitulo}>Exportar lienzo</Text>
            <Text style={styles.opcionTexto}>Descarga tu topología como archivo para respaldarla o abrirla en otro equipo. Las fotos no se incluyen.</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity onPress={onImportar} accessibilityRole="button" testID="archivo-importar" style={styles.opcion}>
          <Upload size={20} color="#1D4ED8" />
          <View style={{ flex: 1 }}>
            <Text style={styles.opcionTitulo}>{campo ? "Importar como nodo nuevo" : "Importar lienzo"}</Text>
            <Text style={styles.opcionTexto}>{campo
              ? "Abre un archivo exportado como un nodo nuevo en Mis nodos. El nodo abierto no se toca."
              : "Abre un archivo que hayas exportado. Reemplaza lo que hay ahora en el lienzo."}</Text>
          </View>
        </TouchableOpacity>
      </Pressable>
    </Pressable>
  </Modal>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "center", alignItems: "center", padding: 16 },
  tarjeta: { width: "100%", maxWidth: 420, backgroundColor: "#fff", borderRadius: 16, padding: 16, gap: 8 },
  encabezado: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titulo: { fontSize: 18, fontWeight: "800", color: "#111827" },
  cerrar: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  opcion: { flexDirection: "row", gap: 12, alignItems: "flex-start", padding: 12, minHeight: 44, borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB" },
  opcionTitulo: { fontSize: 15, fontWeight: "800", color: "#111827" },
  opcionTexto: { fontSize: 13, color: "#4B5563", lineHeight: 19, marginTop: 2 },
});
