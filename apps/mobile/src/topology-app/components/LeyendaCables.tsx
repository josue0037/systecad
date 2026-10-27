import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { COLORES_CABLE } from "@compuzells/core";
import { useDataStore } from "../store/dataStore";

const ENTRADAS: { color: string; texto: string; punteado?: boolean }[] = [
  { color: COLORES_CABLE.cdPositivo, texto: "CD positivo (+)" },
  { color: COLORES_CABLE.cdNegativo, texto: "CD negativo (−)" },
  { color: COLORES_CABLE.ca, texto: "CA 110/127 V" },
  { color: COLORES_CABLE.utp, texto: "UTP: datos (y PoE si sale de un puerto PoE out)" },
  { color: COLORES_CABLE.fibra, texto: "Fibra óptica" },
  { color: COLORES_CABLE.rf, texto: "RF: coaxial a antena" },
  { color: "#D97706", texto: "Punteado ámbar: conexión con aviso", punteado: true },
];

/** Leyenda de colores de cable, plegable y siempre a la mano en el lienzo (QA-03). */
export default function LeyendaCables() {
  const [abierta, setAbierta] = useState(false);
  const aMano = useDataStore((s) => Object.values(s.connections).filter((c) => c.colorManual).length);
  return (
    <View style={styles.caja} pointerEvents="box-none">
      {abierta && (
        <View style={styles.panel}>
          {ENTRADAS.map((e) => (
            <View key={e.texto} style={styles.fila}>
              <View style={[styles.muestra, { backgroundColor: e.punteado ? "transparent" : e.color },
                e.punteado && { borderTopWidth: 2, borderStyle: "dashed", borderColor: e.color, height: 0 }]} />
              <Text style={styles.texto}>{e.texto}</Text>
            </View>
          ))}
          {aMano ? <Text style={[styles.texto, styles.aMano]} testID="leyenda-a-mano">
            {aMano === 1 ? "1 cable tiene" : `${aMano} cables tienen`} el color cambiado a mano: no sigue esta norma. En CD el polo va escrito sobre el cable.
          </Text> : null}
        </View>
      )}
      <TouchableOpacity style={styles.boton} onPress={() => setAbierta((v) => !v)} accessibilityRole="button"
        accessibilityState={{ expanded: abierta }} testID="leyenda-cables">
        <Text style={styles.textoBoton}>{abierta ? "Ocultar colores" : "Colores de cable"}</Text>
      </TouchableOpacity>
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { position: "absolute", left: 10, bottom: 10, zIndex: 30, alignItems: "flex-start", gap: 6 },
  panel: { backgroundColor: "#FFF", borderRadius: 8, borderWidth: 1, borderColor: "#CBD5E1", padding: 8, gap: 5, maxWidth: 300 },
  fila: { flexDirection: "row", alignItems: "center", gap: 8 },
  muestra: { width: 22, height: 4, borderRadius: 2 },
  texto: { fontSize: 11, color: "#334155" },
  aMano: { borderTopWidth: 1, borderTopColor: "#E2E8F0", paddingTop: 5, color: "#92400E" },
  boton: { backgroundColor: "#FFF", borderRadius: 14, borderWidth: 1, borderColor: "#CBD5E1", paddingHorizontal: 10, paddingVertical: 5 },
  textoBoton: { fontSize: 11, fontWeight: "700", color: "#1E3A5F" },
});
