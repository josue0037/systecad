import React, { useState } from "react";
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CircleHelp, Ellipsis, Eraser, FolderOpen, Lightbulb, LogOut, MapPin, Sparkles, X } from "lucide-react-native";

/** Alto que ocupa el botón Más con su margen: lo que flota abajo a la derecha sube esto en el móvil. */
export const ALTO_BOTON_MAS = 72;

interface Props {
  ejemplo: boolean;
  /** Hay un nodo de campo abierto: sin Limpiar (se borra desde Mis nodos). */
  campo: boolean;
  onMisNodos: () => void;
  onVerEjemplo: () => void;
  onArchivo: () => void;
  onLimpiar: () => void;
  onTutorial: () => void;
  onCerrarSesion: () => void;
  /** Hay versiones sin leer en Novedades: punto azul en Más y en la opción. */
  hayNovedades: boolean;
  onNovedades: () => void;
}

/** Móvil: las acciones que no caben en el encabezado van en un botón flotante abajo a la derecha. */
export default function MenuMas({ ejemplo, campo, onMisNodos, onVerEjemplo, onArchivo, onLimpiar, onTutorial, onCerrarSesion, hayNovedades, onNovedades }: Props) {
  const [abierto, setAbierto] = useState(false);
  const elegir = (accion: () => void) => () => { setAbierto(false); accion(); };
  const opciones = [
    { texto: "Mis nodos", Icono: MapPin, color: "#1D4ED8", accion: onMisNodos, id: "beta-mis-nodos" },
    ...(ejemplo ? [] : [
      { texto: "Ver ejemplo", Icono: Lightbulb, color: "#B45309", accion: onVerEjemplo, id: "beta-ejemplo" },
      { texto: "Archivo: exportar o importar", Icono: FolderOpen, color: "#1D4ED8", accion: onArchivo, id: "beta-archivo" },
      ...(campo ? [] : [{ texto: "Limpiar topología", Icono: Eraser, color: "#B91C1C", accion: onLimpiar, id: "beta-limpiar" }]),
    ]),
    { texto: "Novedades", Icono: Sparkles, color: "#1D4ED8", accion: onNovedades, id: "beta-novedades" },
    { texto: "Tutorial", Icono: CircleHelp, color: "#374151", accion: onTutorial, id: "beta-tutorial" },
    { texto: "Cerrar sesión", Icono: LogOut, color: "#374151", accion: onCerrarSesion, id: "beta-salir" },
  ];
  return <>
    <TouchableOpacity onPress={() => setAbierto(true)} accessibilityRole="button" accessibilityLabel="Más opciones" testID="beta-mas" style={styles.boton}>
      <Ellipsis size={22} color="#fff" />
      <Text style={styles.botonTexto}>Más</Text>
      {hayNovedades ? <View style={[styles.punto, styles.puntoBoton]} testID="beta-mas-punto" /> : null}
    </TouchableOpacity>
    <Modal visible={abierto} transparent animationType="fade" onRequestClose={() => setAbierto(false)}>
      <Pressable style={styles.fondo} onPress={() => setAbierto(false)} accessibilityLabel="Cerrar">
        <Pressable style={styles.hoja} testID="beta-mas-menu" onPress={() => { /* que el toque no cierre */ }}>
          <View style={styles.encabezado}>
            <Text style={styles.titulo}>Más</Text>
            <TouchableOpacity onPress={() => setAbierto(false)} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar}>
              <X size={18} color="#374151" />
            </TouchableOpacity>
          </View>
          {opciones.map(({ texto, Icono, color, accion, id }) => <TouchableOpacity key={id} onPress={elegir(accion)} accessibilityRole="button" testID={id} style={styles.opcion}>
            <Icono size={20} color={color} />
            <Text style={[styles.opcionTexto, { color }]}>{texto}</Text>
            {id === "beta-novedades" && hayNovedades ? <View style={styles.punto} accessibilityLabel="sin leer" /> : null}
          </TouchableOpacity>)}
        </Pressable>
      </Pressable>
    </Modal>
  </>;
}

const styles = StyleSheet.create({
  boton: { position: "absolute", right: 16, bottom: 16, zIndex: 40, height: 52, minWidth: 52, paddingHorizontal: 14, borderRadius: 26,
    flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, backgroundColor: "#1D4ED8",
    shadowColor: "#000", shadowOpacity: 0.2, shadowRadius: 8, shadowOffset: { width: 0, height: 3 }, elevation: 6 },
  botonTexto: { color: "#fff", fontWeight: "800" },
  fondo: { flex: 1, backgroundColor: "rgba(15,23,42,0.4)", justifyContent: "flex-end" },
  hoja: { backgroundColor: "#fff", borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, paddingBottom: 24, gap: 4 },
  encabezado: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titulo: { fontSize: 18, fontWeight: "800", color: "#111827" },
  cerrar: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  opcion: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 8, borderRadius: 10 },
  opcionTexto: { fontSize: 15, fontWeight: "700" },
  punto: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#2563EB", borderWidth: 2, borderColor: "#fff" },
  puntoBoton: { position: "absolute", top: 4, right: 4 },
});
