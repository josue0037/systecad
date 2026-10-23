import React from "react";
import { Animated, Pressable, StyleSheet, Text, View } from "react-native";
import { Crosshair, PlugZap, X } from "lucide-react-native";
import type { BorneRecomendado, PasoRecomendado } from "@compuzells/core";
import { useLocatePulse } from "../utils/useLocatePulse";

type Punto = { x: number; y: number };

/**
 * Aro que late sobre un borne del lienzo. Va en coordenadas del lienzo, así que
 * se agranda al alejar para que siga viéndose del mismo tamaño en pantalla.
 */
function Aro({ centro, color, zoom, testID }: { centro: Punto; color: string; zoom: number; testID: string }) {
  const { opacity, scale } = useLocatePulse();
  const d = 30 / Math.max(zoom, 0.25);
  return <View testID={testID} pointerEvents="none" style={{ position: "absolute", left: centro.x - d / 2, top: centro.y - d / 2, width: d, height: d, zIndex: 12, alignItems: "center", justifyContent: "center" }}>
    <Animated.View style={{ position: "absolute", width: d, height: d, borderRadius: d / 2, borderWidth: 3 / Math.max(zoom, 0.25), borderColor: color, backgroundColor: `${color}22`, opacity, transform: [{ scale }] }} />
  </View>;
}

/** Bornes del paso que sigue: ámbar los del equipo del paso, verdes los libres del otro lado. */
export function BornesGuia({ paso, anclaPuerto, zoom }: {
  paso: PasoRecomendado; anclaPuerto: (equipo: string, puerto: string) => Punto | null; zoom: number;
}) {
  const aros = (bornes: BorneRecomendado[] | undefined, color: string, tipo: string) => (bornes ?? []).map(b => {
    const centro = anclaPuerto(b.equipo, b.puerto);
    return centro ? <Aro key={`${tipo}-${b.equipo}-${b.puerto}`} centro={centro} color={color} zoom={zoom} testID={`guia-${tipo}-${b.equipo}-${b.puerto}`} /> : null;
  });
  return <>{aros(paso.puertos, "#F59E0B", "borne")}{aros(paso.destinos, "#10B981", "destino")}</>;
}

/** Marca "Sin energía" sobre cada equipo que se apaga al quitar el de la simulación. */
export function MarcasSinEnergia({ quitado, apagados, posicion, zoom }: {
  quitado: string; apagados: string[]; posicion: (id: string) => Punto | null; zoom: number;
}) {
  const escala = 1 / Math.max(zoom, 0.25);
  const marca = (id: string, texto: string, quitar: boolean) => {
    const p = posicion(id);
    if (!p) return null;
    return <View key={id} testID={quitar ? `simulacion-quitado-${id}` : `simulacion-apagado-${id}`} pointerEvents="none"
      style={[styles.marca, quitar ? styles.marcaQuitar : styles.marcaApagado, { left: p.x, top: p.y - 26 * escala, transform: [{ scale: escala }], transformOrigin: "left bottom" } as any]}>
      <Text style={[styles.marcaTexto, quitar && { color: "#fff" }]}>{texto}</Text>
    </View>;
  };
  return <>{marca(quitado, "Lo quitas", true)}{apagados.map(id => marca(id, "Sin energía", false))}</>;
}

/** Barra arriba del lienzo mientras dura la guía o la simulación. */
export function BarraGuia({ titulo, texto, listo, onVer, onCerrar, testID }: {
  titulo: string; texto: string; listo?: boolean; onVer?: () => void; onCerrar: () => void; testID: string;
}) {
  return <View style={[styles.barra, listo && styles.barraLista]} testID={testID} accessibilityRole={"status" as any} accessibilityLiveRegion="polite">
    <PlugZap size={16} color={listo ? "#047857" : "#B45309"} />
    <View style={{ flex: 1 }}>
      <Text style={[styles.titulo, listo && { color: "#047857" }]}>{titulo}</Text>
      <Text style={styles.texto} numberOfLines={3}>{texto}</Text>
    </View>
    {onVer ? <Pressable onPress={onVer} accessibilityRole="button" accessibilityLabel="Centrar en el lienzo" testID={`${testID}-ver`}
      style={({ hovered }: any) => [styles.boton, hovered && styles.botonHover]}>
      <Crosshair size={16} color="#1D4ED8" />
    </Pressable> : null}
    <Pressable onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Terminar" testID={`${testID}-cerrar`}
      style={({ hovered }: any) => [styles.boton, hovered && styles.botonHover]}>
      <X size={16} color="#374151" />
    </Pressable>
  </View>;
}

const styles = StyleSheet.create({
  barra: { flexDirection: "row", alignItems: "center", gap: 10, marginHorizontal: 8, marginVertical: 4, paddingHorizontal: 12, paddingVertical: 8, borderRadius: 10, borderWidth: 1, borderColor: "#FCD34D", backgroundColor: "#FFFBEB" },
  barraLista: { borderColor: "#A7F3D0", backgroundColor: "#ECFDF5" },
  titulo: { fontSize: 12, fontWeight: "800", color: "#B45309" },
  texto: { fontSize: 13, color: "#1F2937", lineHeight: 18 },
  boton: { width: 36, height: 36, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  botonHover: { backgroundColor: "#F3F4F6" },
  marca: { position: "absolute", zIndex: 12, paddingHorizontal: 8, paddingVertical: 3, borderRadius: 10, borderWidth: 1 },
  marcaQuitar: { backgroundColor: "#DC2626", borderColor: "#B91C1C" },
  marcaApagado: { backgroundColor: "#F3F4F6", borderColor: "#9CA3AF" },
  marcaTexto: { fontSize: 12, fontWeight: "800", color: "#4B5563" },
});
