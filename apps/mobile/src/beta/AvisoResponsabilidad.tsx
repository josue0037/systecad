import React, { useEffect, useState } from "react";
import { Modal, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Square, SquareCheck, TriangleAlert } from "lucide-react-native";
import { abrir } from "./TutorialBeta";

interface Props {
  visible: boolean;
  onEnterado: () => void;
}

/**
 * Aviso que aparece al poner el primer elemento de cada diagrama nuevo.
 * Solo se cierra marcando "Enterado": no hay otra forma de seguir.
 */
export default function AvisoResponsabilidad({ visible, onEnterado }: Props) {
  const [enterado, setEnterado] = useState(false);
  useEffect(() => { if (visible) setEnterado(false); }, [visible]);
  const Casilla = enterado ? SquareCheck : Square;

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={() => { if (enterado) onEnterado(); }}>
    <View style={styles.fondo}>
      <View style={styles.tarjeta} testID="aviso-responsabilidad">
        <TriangleAlert size={40} color="#B45309" />
        <Text style={styles.titulo}>Antes de seguir</Text>
        <Text style={styles.texto}>
          Systecad es un simulador experimental y no está certificado. Úsalo bajo tu propia responsabilidad.
        </Text>
        <Text style={styles.texto}>
          Antes de instalar, conectar o energizar, lee las cajas, etiquetas e instructivos de los equipos físicos y sigue lo que indica el fabricante.
        </Text>
        <Text style={styles.texto}>
          No nos hacemos responsables por daños o pérdida de equipos.
        </Text>
        <Text style={styles.enlace} onPress={() => abrir("/terminos")} accessibilityRole="link">Términos de uso</Text>

        <TouchableOpacity onPress={() => setEnterado(v => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: enterado }}
          testID="aviso-enterado" style={styles.casilla}>
          <Casilla size={22} color={enterado ? "#1D4ED8" : "#6B7280"} />
          <Text style={styles.casillaTexto}>Enterado</Text>
        </TouchableOpacity>

        <TouchableOpacity onPress={onEnterado} disabled={!enterado} accessibilityRole="button" accessibilityState={{ disabled: !enterado }}
          testID="aviso-continuar" style={[styles.principal, !enterado && styles.apagado]}>
          <Text style={styles.principalTexto}>Continuar</Text>
        </TouchableOpacity>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(15,23,42,0.6)", justifyContent: "center", alignItems: "center", padding: 16 },
  tarjeta: { width: "100%", maxWidth: 420, backgroundColor: "#fff", borderRadius: 16, padding: 20, alignItems: "center", gap: 10 },
  titulo: { fontSize: 19, fontWeight: "800", color: "#111827", textAlign: "center" },
  texto: { fontSize: 15, color: "#4B5563", textAlign: "center", lineHeight: 22 },
  enlace: { color: "#1D4ED8", fontWeight: "700", textDecorationLine: "underline", paddingVertical: 6 },
  casilla: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, alignSelf: "center", marginTop: 4 },
  casillaTexto: { color: "#111827", fontSize: 16, fontWeight: "700" },
  principal: { minHeight: 44, alignSelf: "stretch", alignItems: "center", justifyContent: "center", borderRadius: 999, backgroundColor: "#1D4ED8" },
  apagado: { opacity: 0.4 },
  principalTexto: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
