import React from "react";
import { StyleSheet, Text } from "react-native";

/** Etiqueta "Nuevo" de una ficha recién agregada al catálogo que el técnico todavía no ha visto. */
export default function InsigniaNueva() {
  return <Text style={styles.insignia} accessibilityLabel="Nuevo en el catálogo">Nuevo</Text>;
}

const styles = StyleSheet.create({
  insignia: {
    fontSize: 11, fontWeight: "800", color: "#9A3412", backgroundColor: "#FFEDD5",
    borderRadius: 999, paddingHorizontal: 7, paddingVertical: 1, overflow: "hidden",
  },
});
