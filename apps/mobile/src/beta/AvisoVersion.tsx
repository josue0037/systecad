import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { FolderOpen, RefreshCw, Sparkles, X } from "lucide-react-native";
import type { Version } from "./novedades-formato";

interface Props {
  /** "nueva": hay una publicación que esta pestaña aún no carga. "leer": esta versión trae novedades sin leer. */
  modo: "nueva" | "leer";
  v: Version;
  compacto: boolean;
  /** Solo en "nueva": la versión guarda la topología de otra forma y hay que exportarla antes. */
  pierdeSesion?: boolean;
  onDetalle: () => void;
  onCerrar: () => void;
  onRecargar?: () => void;
  onArchivo?: () => void;
}

/** Franja bajo las pestañas: título, resumen y "Ver más detalles"; en "nueva", también Recargar. Nunca recarga sola. */
export default function AvisoVersion({ modo, v, compacto, pierdeSesion, onDetalle, onCerrar, onRecargar, onArchivo }: Props) {
  const nueva = modo === "nueva";
  const Icono = nueva ? RefreshCw : Sparkles;
  return <View style={[styles.franja, nueva ? styles.nueva : styles.leer]} testID={nueva ? "aviso-version-nueva" : "aviso-novedades"} accessibilityRole="alert">
    <Icono size={18} color={nueva ? "#3730A3" : "#1D4ED8"} style={{ marginTop: 2 }} />
    <View style={{ flex: 1, gap: 2 }}>
      <Text style={styles.titulo} numberOfLines={compacto ? 2 : 1}>
        {nueva ? `Hay una versión nueva (v${v.version}): ${v.titulo}` : `Novedades de la v${v.version}: ${v.titulo}`}
      </Text>
      <Text style={styles.resumen} numberOfLines={compacto ? 2 : 1}>{v.resumen}</Text>
      {nueva && pierdeSesion ? <Text style={styles.advertencia}>Esta versión guarda la topología de otra forma: expórtala con Archivo antes de recargar.</Text> : null}
      <View style={styles.acciones}>
        <TouchableOpacity onPress={onDetalle} accessibilityRole="button" testID={nueva ? "aviso-version-detalle" : "aviso-novedades-detalle"} style={styles.secundario}>
          <Text style={styles.secundarioTexto}>Ver más detalles</Text>
        </TouchableOpacity>
        {nueva && pierdeSesion && onArchivo ? <TouchableOpacity onPress={onArchivo} accessibilityRole="button" style={styles.secundario}>
          <FolderOpen size={14} color="#1D4ED8" />
          <Text style={styles.secundarioTexto}>Archivo</Text>
        </TouchableOpacity> : null}
        {nueva && onRecargar ? <TouchableOpacity onPress={onRecargar} accessibilityRole="button" testID="aviso-version-recargar" style={styles.principal}>
          <RefreshCw size={14} color="#fff" />
          <Text style={styles.principalTexto}>Recargar</Text>
        </TouchableOpacity> : null}
      </View>
    </View>
    <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel={nueva ? "Recordármelo después" : "Cerrar novedades"} testID={nueva ? "aviso-version-cerrar" : "aviso-novedades-cerrar"} style={styles.cerrar}>
      <X size={16} color="#374151" />
    </TouchableOpacity>
  </View>;
}

const styles = StyleSheet.create({
  franja: { flexDirection: "row", alignItems: "flex-start", gap: 8, paddingLeft: 12, paddingVertical: 8, borderBottomWidth: 1 },
  nueva: { backgroundColor: "#EEF2FF", borderBottomColor: "#C7D2FE" },
  leer: { backgroundColor: "#EFF6FF", borderBottomColor: "#BFDBFE" },
  titulo: { fontWeight: "800", color: "#111827", fontSize: 14 },
  resumen: { color: "#374151", fontSize: 13, lineHeight: 18 },
  advertencia: { color: "#92400E", fontSize: 13, fontWeight: "700" },
  acciones: { flexDirection: "row", gap: 8, flexWrap: "wrap", marginTop: 4 },
  secundario: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: "#BFDBFE", backgroundColor: "#fff" },
  secundarioTexto: { color: "#1D4ED8", fontWeight: "700", fontSize: 13 },
  principal: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36, paddingHorizontal: 14, borderRadius: 999, backgroundColor: "#1D4ED8" },
  principalTexto: { color: "#fff", fontWeight: "800", fontSize: 13 },
  cerrar: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
});
