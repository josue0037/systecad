import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { BookOpen, Ellipsis, MapPin, Ruler, Share2 } from "lucide-react-native";
import type { Seccion } from "./BarraLateral";

const ITEMS: { id: Seccion | "mas"; texto: string; Icono: typeof Share2 }[] = [
  { id: "lienzo", texto: "Lienzo", Icono: Share2 },
  { id: "escala", texto: "Escala", Icono: Ruler },
  { id: "catalogo", texto: "Catálogo", Icono: BookOpen },
  { id: "nodos", texto: "Nodos", Icono: MapPin },
  { id: "mas", texto: "Más", Icono: Ellipsis },
];

/**
 * Teléfono: las secciones van abajo, al alcance del pulgar, en lugar de las pestañas de arriba y el botón
 * flotante Más (que tapaba el lienzo). Feedback y el resto de acciones están en Más.
 */
export default function BarraInferior({ seccion, onSeccion, onMas, masActivo, hayNovedades }: {
  seccion: Seccion; onSeccion: (s: Seccion) => void; onMas: () => void; masActivo: boolean; hayNovedades: boolean;
}) {
  return <View style={styles.barra} accessibilityRole="tablist" testID="barra-inferior">
    {ITEMS.map(({ id, texto, Icono }) => {
      const activa = id === "mas" ? masActivo : seccion === id;
      const color = activa ? "#1D4ED8" : "#6B7280";
      return <TouchableOpacity key={id} onPress={() => (id === "mas" ? onMas() : onSeccion(id))}
        accessibilityRole={id === "mas" ? "button" : "tab"} accessibilityState={{ selected: activa }}
        accessibilityLabel={id === "mas" ? (hayNovedades ? "Más opciones (hay novedades sin leer)" : "Más opciones") : texto}
        testID={id === "mas" ? "beta-mas" : `pestana-${id}`} style={styles.item}>
        <View style={[styles.icono, activa && styles.iconoActivo]}>
          <Icono size={20} color={color} />
          {id === "mas" && hayNovedades ? <View style={styles.punto} testID="beta-mas-punto" /> : null}
        </View>
        <Text style={[styles.texto, { color }]} numberOfLines={1}>{texto}</Text>
      </TouchableOpacity>;
    })}
  </View>;
}

const styles = StyleSheet.create({
  barra: { flexDirection: "row", backgroundColor: "#fff", borderTopWidth: 1, borderTopColor: "#E5E7EB", paddingTop: 4, paddingBottom: 6 },
  item: { flex: 1, minHeight: 52, alignItems: "center", justifyContent: "center", gap: 2 },
  icono: { width: 48, height: 28, borderRadius: 14, alignItems: "center", justifyContent: "center" },
  iconoActivo: { backgroundColor: "#DBEAFE" },
  texto: { fontSize: 11, fontWeight: "700" },
  punto: { position: "absolute", top: 2, right: 10, width: 9, height: 9, borderRadius: 5, backgroundColor: "#2563EB", borderWidth: 1.5, borderColor: "#fff" },
});
