import React, { useState } from "react";
import { Modal, View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { TopologyIcon } from "./TopologyIcon";
import { useUiStore } from "../store/uiStore";

interface Step {
  icon: string;
  title: string;
  text: string;
}

const STEPS: Step[] = [
  {
    icon: "building",
    title: "Crea tu topología",
    text: "Da doble tap o deja presionado el lienzo en blanco para agregar un edificio, un contenedor o un dispositivo.",
  },
  {
    icon: "wrench",
    title: "Edita cualquier objeto",
    text: "Da doble tap sobre un edificio, contenedor o dispositivo para abrir su formulario y modificarlo o borrarlo.",
  },
  {
    icon: "package",
    title: "Arrastra para anidar",
    text: "Deja presionado un dispositivo hasta que se levante, arrástralo y suéltalo encima de un contenedor o edificio para colocarlo dentro. Arrastra un contenedor sobre un edificio para guardarlo en él.",
  },
  {
    icon: "cable",
    title: "Conecta dispositivos",
    text: "Toca un borne del equipo de origen para empezar el cable y luego un borne del destino. También puedes usar Conectar con tarjetas sin ficha. El estado calculado de la topología aparece junto al estado del sitio.",
  },
  {
    icon: "cable",
    title: "Cables con curvas suaves",
    text: "Toca un trazo para seleccionarlo. La tarjeta muestra los dos extremos, la función, el voltaje o PoE y los avisos. Desde allí puedes editar o quitar el cable.",
  },
  {
    icon: "cable",
    title: "Cómo se alimenta",
    text: "La energía sale de una línea CFE o de un sistema solar completo (panel → controlador → batería); una batería sin recarga no sostiene nada. Repártela con tomas, bloques o la línea CD y usa un eliminador, inyector o convertidor compatible. En cada dispositivo puedes ver los pasos de alimentación y ajustar el voltaje de instancia.",
  },
  {
    icon: "cable",
    title: "Puertos de cada dispositivo",
    text: "Los puertos y bornes de los modelos con vista vienen de su ficha técnica. Mantén presionado un borne para ver sus datos. En modelos genéricos puedes editar sus puertos en el formulario.",
  },
  {
    icon: "package",
    title: "Sacar / editar objetos",
    text: "Toca una vez un objeto (o el encabezado de una caja) para abrir sus opciones: ver sus conexiones con sus puertos, sacarlo al lienzo si está anidado o editarlo.",
  },
  {
    icon: "database",
    title: "Panel de elementos",
    text: "Toca Lista para localizar y centrar un elemento. Usa Ajustar para ver toda la topología y ? para volver a esta guía.",
  },
];

interface Props {
  visible: boolean;
  onClose: () => void;
}

/** Guía de bienvenida en pasos. Se muestra la primera vez que se abre la
 *  app y puede volver a abrirse con el botón "?" de la barra superior. */
export default function GuideOverlay({ visible, onClose }: Props) {
  const [step, setStep] = useState(0);
  const dismissGuide = useUiStore((s) => s.dismissGuide);
  const last = step === STEPS.length - 1;

  React.useEffect(() => {
    if (visible) setStep(0);
  }, [visible]);

  const s = STEPS[step];

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.overlay}>
        <View style={styles.card}>
          <View style={styles.dots}>
            {STEPS.map((_, i) => (
              <View key={i} style={[styles.dot, i === step && styles.dotActive]} />
            ))}
          </View>
          <View style={{ marginBottom: 10 }}><TopologyIcon name={s.icon} size={44} color="#2563EB" /></View>
          <Text style={styles.title}>{s.title}</Text>
          <Text style={styles.text}>{s.text}</Text>

          <View style={styles.actions}>
            <TouchableOpacity onPress={() => { dismissGuide(); onClose(); }}>
              <Text style={styles.skip}>No mostrar más</Text>
            </TouchableOpacity>
            <TouchableOpacity
              style={[styles.nextBtn, last && styles.finishBtn]}
              onPress={() => (last ? onClose() : setStep((v) => v + 1))}
            >
              <Text style={styles.nextText}>{last ? "¡A empezar!" : "Siguiente"}</Text>
            </TouchableOpacity>
          </View>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(15,23,42,0.6)", justifyContent: "center", padding: 28 },
  card: { backgroundColor: "#fff", borderRadius: 18, padding: 24, alignItems: "center" },
  dots: { flexDirection: "row", gap: 6, marginBottom: 16 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#E5E7EB" },
  dotActive: { backgroundColor: "#2563EB", width: 20 },
  icon: { fontSize: 44, marginBottom: 10 },
  title: { fontSize: 20, fontWeight: "800", color: "#111827", textAlign: "center" },
  text: { fontSize: 14, color: "#4B5563", textAlign: "center", marginTop: 8, lineHeight: 21 },
  actions: { flexDirection: "row", alignItems: "center", marginTop: 24, alignSelf: "stretch", justifyContent: "space-between" },
  skip: { fontSize: 15, color: "#9CA3AF", fontWeight: "600" },
  nextBtn: { backgroundColor: "#2563EB", paddingHorizontal: 22, paddingVertical: 12, borderRadius: 24 },
  finishBtn: { backgroundColor: "#16A34A" },
  nextText: { color: "#fff", fontWeight: "700", fontSize: 15 },
});
