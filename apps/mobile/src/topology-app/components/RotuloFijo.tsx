import React from "react";
import { StyleSheet, Text, View } from "react-native";

interface Props {
  texto: string;
  /** Segunda línea corta (estado, tipo de caja). */
  detalle?: string;
  zoom: number;
  /** Ancho del objeto en unidades del lienzo: el rótulo no pasa de ahí (con un mínimo legible). */
  ancho?: number;
  color?: string;
  testID?: string;
}

/** Nombre de un objeto que mide lo mismo en pantalla con cualquier zoom: al alejar,
 *  el dibujo se encoge pero el rótulo sigue legible sobre su encabezado. */
export default function RotuloFijo({ texto, detalle, zoom, ancho, color = "#0F172A", testID }: Props) {
  const max = Math.max(96, (ancho ?? 120) * zoom);
  return <View pointerEvents="none" testID={testID} style={[styles.ancla, { transform: [{ scale: 1 / zoom }] }]}>
    <View style={[styles.rotulo, { maxWidth: max }]}>
      <Text style={[styles.texto, { color }]} numberOfLines={1}>{texto}</Text>
      {detalle ? <Text style={styles.detalle} numberOfLines={1}>{detalle}</Text> : null}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  // tapa el encabezado del objeto (cuyo texto ya no se lee) desde su esquina superior izquierda
  ancla: { position: "absolute", left: 0, top: 0, transformOrigin: "0% 0%", zIndex: 4 } as any,
  rotulo: { backgroundColor: "rgba(255,255,255,0.92)", borderRadius: 4, paddingHorizontal: 3, borderWidth: 1, borderColor: "#E2E8F0", alignSelf: "flex-start" },
  texto: { fontSize: 11, lineHeight: 14, fontWeight: "800" },
  detalle: { fontSize: 10, lineHeight: 12, color: "#B45309", fontWeight: "700" },
});
