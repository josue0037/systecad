import React, { useState } from "react";
import { StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { MUESTRAS_CABLE, normalizarHex } from "../utils/colorCable";

interface Props {
  /** Color elegido a mano; null = el de su tipo. */
  valor: string | null;
  onCambiar: (hex: string | null) => void;
}

/** Muestras de color de cable: "Por defecto", los colores comunes en sitio y "Otro" con código. */
export default function SelectorColorCable({ valor, onCambiar }: Props) {
  const [otro, setOtro] = useState<string | null>(null);
  const hexOtro = otro !== null ? normalizarHex(otro) : undefined;
  const elegir = (hex: string | null) => { setOtro(null); onCambiar(hex); };
  return <View style={styles.caja}>
    <View style={styles.muestras}>
      <TouchableOpacity onPress={() => elegir(null)} accessibilityRole="button" accessibilityState={{ selected: !valor }}
        accessibilityLabel="Color por defecto" testID="color-defecto" style={[styles.porDefecto, !valor && styles.elegida]}>
        <Text style={styles.porDefectoTexto}>Por defecto</Text>
      </TouchableOpacity>
      {MUESTRAS_CABLE.map(m => {
        const elegida = !!valor && m.hex.toLowerCase() === valor.toLowerCase();
        return <TouchableOpacity key={m.hex} onPress={() => elegir(m.hex)} accessibilityRole="button" accessibilityLabel={m.nombre}
          accessibilityState={{ selected: elegida }} testID={`color-${m.nombre.toLowerCase()}`} hitSlop={3}
          style={[styles.bola, { backgroundColor: m.hex }, elegida && styles.elegida]} />;
      })}
      <TouchableOpacity onPress={() => setOtro(otro === null ? "" : null)} accessibilityRole="button" accessibilityLabel="Otro color" testID="color-otro"
        style={[styles.bola, styles.otro]}>
        <Text style={styles.otroTexto}>…</Text>
      </TouchableOpacity>
    </View>
    {otro !== null ? <View style={styles.fila}>
      <TextInput value={otro} onChangeText={setOtro} placeholder="#00A3E0" autoCapitalize="none" autoCorrect={false} maxLength={7}
        accessibilityLabel="Código del color" testID="color-otro-codigo" style={styles.campo} />
      <TouchableOpacity disabled={!hexOtro} onPress={() => { if (hexOtro) elegir(hexOtro); }} accessibilityRole="button"
        style={[styles.usar, !hexOtro && { opacity: 0.4 }]} testID="color-otro-usar">
        <Text style={styles.usarTexto}>Usar</Text>
      </TouchableOpacity>
    </View> : null}
  </View>;
}

const styles = StyleSheet.create({
  caja: { gap: 6 },
  fila: { flexDirection: "row", alignItems: "center", gap: 6 },
  muestras: { flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" },
  bola: { width: 22, height: 22, borderRadius: 11, borderWidth: 1, borderColor: "#94A3B8" },
  elegida: { borderWidth: 3, borderColor: "#2563EB" },
  otro: { backgroundColor: "#F1F5F9", alignItems: "center", justifyContent: "center" },
  otroTexto: { fontSize: 11, fontWeight: "800", color: "#475569", lineHeight: 12 },
  porDefecto: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 999, paddingHorizontal: 8, minHeight: 24, justifyContent: "center" },
  porDefectoTexto: { fontSize: 11, fontWeight: "700", color: "#475569" },
  campo: { flex: 1, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, fontSize: 12, fontFamily: "monospace" },
  usar: { backgroundColor: "#1D4ED8", borderRadius: 6, paddingHorizontal: 10, paddingVertical: 5 },
  usarTexto: { color: "#FFF", fontWeight: "700", fontSize: 12 },
});
