import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, Platform } from "react-native";
import { Cable, CircleArrowOutUpRight, Info, MoreHorizontal, Pencil, Trash2, X } from "lucide-react-native";

interface Accion {
  label: string;
  icon?: "connections" | "info" | "release" | "edit" | "delete";
  peligro?: boolean;
  onPress: () => void;
}

const iconos = { connections: Cable, info: Info, release: CircleArrowOutUpRight, edit: Pencil, delete: Trash2 };

interface Props {
  x: number;
  y: number;
  acciones: Accion[];
  onClose: () => void;
  /** Zoom del lienzo: la barra se contra-escala para leerse siempre a tamaño normal. */
  zoom?: number;
}

/** En el teléfono se ven las principales; las demás con "Más". */
const PRINCIPALES = 2;

/** Barra flotante del equipo seleccionado, sobre el lienzo y sin bloquearlo
 *  (estilo Tinkercad): el resto del diagrama sigue siendo tocable. */
export default function BarraSeleccion({ x, y, acciones, onClose, zoom = 1 }: Props) {
  const [todas, setTodas] = useState(Platform.OS === "web");
  const z = zoom > 0 ? zoom : 1;
  const recortar = !todas && acciones.length > PRINCIPALES + 1;
  const visibles = recortar ? acciones.slice(0, PRINCIPALES) : acciones;
  return (
    <View style={[styles.barra, { left: x, top: Math.max(0, y - (ALTO + 6) / z), transform: [{ scale: 1 / z }], transformOrigin: "0 0" }]} testID="barra-seleccion">
      {visibles.map((a) => {
        const Icono = a.icon ? iconos[a.icon] : null;
        return (
          <TouchableOpacity key={a.label} style={styles.boton} onPress={a.onPress} accessibilityRole="button">
            {Icono && <Icono size={14} color={a.peligro ? "#B91C1C" : "#1E3A5F"} />}
            <Text style={[styles.texto, a.peligro && styles.textoPeligro]}>{a.label}</Text>
          </TouchableOpacity>
        );
      })}
      {recortar ? <TouchableOpacity style={styles.boton} onPress={() => setTodas(true)} accessibilityRole="button" accessibilityLabel="Ver más acciones" testID="barra-seleccion-mas">
        <MoreHorizontal size={14} color="#1E3A5F" /><Text style={styles.texto}>Más</Text>
      </TouchableOpacity> : null}
      <TouchableOpacity style={styles.cerrar} onPress={onClose} accessibilityLabel="Quitar selección">
        <X size={14} color="#64748B" />
      </TouchableOpacity>
    </View>
  );
}

const ALTO = 32;

const styles = StyleSheet.create({
  barra: {
    position: "absolute", zIndex: 20, elevation: 20, height: ALTO, flexDirection: "row", alignItems: "center",
    backgroundColor: "#FFFFFF", borderRadius: 8, borderWidth: 1, borderColor: "#CBD5E1", paddingHorizontal: 4,
    shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 6,
  },
  boton: { flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, height: ALTO - 6, borderRadius: 6 },
  texto: { fontSize: 12, fontWeight: "600", color: "#1E3A5F" },
  textoPeligro: { color: "#B91C1C" },
  cerrar: { paddingHorizontal: 6, height: ALTO - 6, justifyContent: "center" },
});
