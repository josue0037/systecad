import React from "react";
import { View, Text, TouchableOpacity, StyleSheet } from "react-native";
import { Pencil, Trash2, X } from "lucide-react-native";
import type { Hallazgo } from "@compuzells/core";
import type { Photo } from "../types";
import ImagePreview from "./ImagePreview";

interface Props {
  x: number;
  y: number;
  color: string;
  /** "EPEVER XTRA4210N:out-p → MikroTik hEX S:dc-p" */
  recorrido: string;
  /** "CD positivo", "UTP · datos + PoE", "UTP · solo datos"… */
  funcion: string;
  voltaje?: string;
  fotos?: Photo[];
  hallazgos: Hallazgo[];
  /** sin onEditar ni onEliminar (lienzo de ejemplo) la tarjeta solo informa */
  onEditar?: () => void;
  onEliminar?: () => void;
  onCerrar: () => void;
}

/** Ficha flotante del cable seleccionado: de dónde a dónde va, qué lleva y
 *  sus avisos, sin tapar el lienzo (QA-03). */
export default function TarjetaCable({ x, y, color, recorrido, funcion, voltaje, fotos, hallazgos, onEditar, onEliminar, onCerrar }: Props) {
  return (
    <View style={[styles.tarjeta, { left: x - ANCHO / 2, top: y + 12 }]} testID="tarjeta-cable">
      <View style={styles.fila}>
        <View style={[styles.muestra, { backgroundColor: color }]} />
        <Text style={styles.funcion}>{funcion}</Text>
        <TouchableOpacity onPress={onCerrar} accessibilityLabel="Quitar selección del cable" style={styles.cerrar}>
          <X size={14} color="#64748B" />
        </TouchableOpacity>
      </View>
      <Text style={styles.recorrido}>{recorrido}</Text>
      {!!voltaje && <Text style={styles.recorrido}>{voltaje}</Text>}
      {fotos?.length ? <View style={styles.fotos} accessibilityLabel={`${fotos.length} fotos del cable`}>
        {fotos.map((foto, i) => <ImagePreview key={foto.id} accessibilityLabel={`Foto ${i + 1} del cable`} uri={foto.uri} imageStyle={styles.foto} compact />)}
      </View> : null}
      {hallazgos.map((h, i) => (
        <Text key={i} style={[styles.hallazgo, h.nivel === "BLOQUEO" && styles.bloqueo]}>{h.mensaje}</Text>
      ))}
      {onEditar || onEliminar ? <View style={styles.acciones}>
        {onEditar ? <TouchableOpacity style={styles.boton} onPress={onEditar} accessibilityRole="button">
          <Pencil size={13} color="#1E3A5F" /><Text style={styles.textoBoton}>Editar</Text>
        </TouchableOpacity> : null}
        {onEliminar ? <TouchableOpacity style={styles.boton} onPress={onEliminar} accessibilityRole="button">
          <Trash2 size={13} color="#B91C1C" /><Text style={[styles.textoBoton, styles.peligro]}>Quitar cable</Text>
        </TouchableOpacity> : null}
      </View> : null}
    </View>
  );
}

const ANCHO = 260;

const styles = StyleSheet.create({
  tarjeta: {
    position: "absolute", zIndex: 25, elevation: 25, width: ANCHO, backgroundColor: "#FFF", borderRadius: 10,
    borderWidth: 1, borderColor: "#CBD5E1", padding: 10, gap: 4, shadowColor: "#000", shadowOpacity: 0.18, shadowRadius: 8,
  },
  fila: { flexDirection: "row", alignItems: "center", gap: 6 },
  muestra: { width: 18, height: 5, borderRadius: 3 },
  funcion: { flex: 1, fontSize: 12, fontWeight: "800", color: "#1E293B" },
  cerrar: { padding: 2 },
  recorrido: { fontSize: 12, color: "#334155", fontFamily: "monospace" },
  hallazgo: { fontSize: 11, color: "#92400E" },
  bloqueo: { color: "#B91C1C" },
  acciones: { flexDirection: "row", gap: 12, marginTop: 4 },
  fotos: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginTop: 4 },
  foto: { width: 48, height: 48, borderRadius: 6, backgroundColor: "#F1F5F9" },
  boton: { flexDirection: "row", alignItems: "center", gap: 4 },
  textoBoton: { fontSize: 12, fontWeight: "700", color: "#1E3A5F" },
  peligro: { color: "#B91C1C" },
});
