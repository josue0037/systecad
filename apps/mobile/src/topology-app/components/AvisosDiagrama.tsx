import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { TriangleAlert, ChevronDown, ChevronUp } from "lucide-react-native";

export interface AvisoAgrupado {
  /** "XTRA4210N ↔ hEX S" o el equipo afectado */
  equipos: string;
  nivel: "AVISO" | "BLOQUEO";
  mensaje: string;
  codigo?: string;
}

/** Avisos de validación del diagrama: una sola línea plegada para no tapar el
 *  lienzo; al abrirla, cada aviso aparece una vez con los equipos que afecta. */
export default function AvisosDiagrama({ avisos, onVerCompatibles }: { avisos: AvisoAgrupado[]; onVerCompatibles?: () => void }) {
  const [abierto, setAbierto] = useState(false);
  if (!avisos.length) return null;
  const bloqueos = avisos.filter((a) => a.nivel === "BLOQUEO").length;
  const resumen = `${avisos.length} ${avisos.length === 1 ? "aviso" : "avisos"} en las conexiones` +
    (bloqueos ? ` · ${bloqueos} ${bloqueos === 1 ? "bloqueo" : "bloqueos"}` : "");
  const Flecha = abierto ? ChevronUp : ChevronDown;
  return (
    <View style={[styles.caja, bloqueos > 0 && styles.cajaBloqueo]}>
      <TouchableOpacity style={styles.cabecera} onPress={() => setAbierto((v) => !v)} accessibilityRole="button"
        accessibilityState={{ expanded: abierto }} testID="avisos-diagrama">
        <TriangleAlert size={14} color={bloqueos ? "#B91C1C" : "#92400E"} />
        <Text style={[styles.resumen, bloqueos > 0 && styles.textoBloqueo]} numberOfLines={1}>{resumen}</Text>
        <Text style={styles.ver}>{abierto ? "Ocultar" : "Ver"}</Text>
        <Flecha size={14} color="#92400E" />
      </TouchableOpacity>
      {abierto && (
        <View style={styles.lista}>
          {avisos.map((a, i) => <View key={i}>
            <Text style={[styles.item, a.nivel === "BLOQUEO" && styles.textoBloqueo]}>
              <Text style={styles.equipos}>{a.equipos}: </Text>{a.mensaje}
            </Text>
            {a.codigo === 'POE_INSUFICIENTE' && onVerCompatibles &&
              <TouchableOpacity accessibilityRole="button" onPress={onVerCompatibles}>
                <Text style={styles.ver}>Ver equipos compatibles</Text>
              </TouchableOpacity>}
          </View>)}
        </View>
      )}
    </View>
  );
}

const styles = StyleSheet.create({
  caja: { backgroundColor: "#FEF3C7", borderBottomWidth: 1, borderBottomColor: "#FCD34D" },
  cajaBloqueo: { backgroundColor: "#FEE2E2", borderBottomColor: "#FCA5A5" },
  cabecera: { flexDirection: "row", alignItems: "center", gap: 6, paddingHorizontal: 10, paddingVertical: 6 },
  resumen: { flex: 1, color: "#92400E", fontWeight: "700", fontSize: 12 },
  ver: { color: "#92400E", fontSize: 12, fontWeight: "600" },
  lista: { paddingHorizontal: 10, paddingBottom: 8, gap: 4, maxHeight: 160, overflow: "scroll" },
  item: { color: "#92400E", fontSize: 12 },
  equipos: { fontWeight: "700" },
  textoBloqueo: { color: "#B91C1C" },
});
