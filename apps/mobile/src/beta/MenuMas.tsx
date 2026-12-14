import React from "react";
import { Modal, Pressable, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CircleHelp, Eraser, FolderOpen, Lightbulb, LogOut, MessageSquare, Sparkles, X } from "lucide-react-native";

/** Margen inferior de lo que flota abajo en el móvil: el botón Más ya no flota, va en la barra inferior. */
export const ALTO_BOTON_MAS = 12;

interface Props {
  abierto: boolean;
  onCerrar: () => void;
  ejemplo: boolean;
  /** Hay un nodo de campo abierto: sin Limpiar (se borra desde Mis nodos). */
  campo: boolean;
  onFeedback: () => void;
  onVerEjemplo: () => void;
  onArchivo: () => void;
  onLimpiar: () => void;
  onTutorial: () => void;
  onCerrarSesion: () => void;
  /** Hay versiones sin leer en Novedades: punto azul en Más y en la opción. */
  hayNovedades: boolean;
  onNovedades: () => void;
  /** Versión, usuario y rol: en el móvil salen del encabezado y se leen aquí. */
  cuenta?: string;
}

/** Móvil: la hoja que abre Más en la barra inferior, con las acciones que no caben en el encabezado. */
export default function MenuMas({ abierto, onCerrar, ejemplo, campo, onFeedback, onVerEjemplo, onArchivo, onLimpiar, onTutorial, onCerrarSesion, hayNovedades, onNovedades, cuenta }: Props) {
  const setAbierto = (v: boolean) => { if (!v) onCerrar(); };
  const elegir = (accion: () => void) => () => { setAbierto(false); accion(); };
  const opciones = [
    { texto: "Feedback", Icono: MessageSquare, color: "#1D4ED8", accion: onFeedback, id: "beta-feedback" },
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
    <Modal visible={abierto} transparent animationType="fade" onRequestClose={() => setAbierto(false)}>
      <Pressable style={styles.fondo} onPress={() => setAbierto(false)} accessibilityLabel="Cerrar">
        <Pressable style={styles.hoja} testID="beta-mas-menu" onPress={() => { /* que el toque no cierre */ }}>
          <View style={styles.encabezado}>
            <Text style={styles.titulo}>Más</Text>
            <TouchableOpacity onPress={() => setAbierto(false)} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar}>
              <X size={18} color="#374151" />
            </TouchableOpacity>
          </View>
          {cuenta ? <Text style={styles.cuenta} testID="beta-mas-cuenta" numberOfLines={2}>{cuenta}</Text> : null}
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
  fondo: { flex: 1, backgroundColor: "rgba(15,23,42,0.4)", justifyContent: "flex-end" },
  hoja: { backgroundColor: "#fff", borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, paddingBottom: 24, gap: 4 },
  encabezado: { flexDirection: "row", alignItems: "center", justifyContent: "space-between" },
  titulo: { fontSize: 18, fontWeight: "800", color: "#111827" },
  cuenta: { fontSize: 12, color: "#6B7280", paddingHorizontal: 8, paddingBottom: 4 },
  cerrar: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  opcion: { flexDirection: "row", alignItems: "center", gap: 12, minHeight: 48, paddingHorizontal: 8, borderRadius: 10 },
  opcionTexto: { fontSize: 15, fontWeight: "700" },
  punto: { width: 10, height: 10, borderRadius: 5, backgroundColor: "#2563EB", borderWidth: 2, borderColor: "#fff" },
});
