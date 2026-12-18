import React, { useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, Platform } from "react-native";
import { ChevronDown, ChevronUp, Pencil, Trash2, X } from "lucide-react-native";
import type { Hallazgo } from "@compuzells/core";
import type { Photo } from "../types";
import ImagePreview from "./ImagePreview";
import { nombreColor } from "../utils/colorCable";
import SelectorColorCable from "./SelectorColorCable";
import EditorMarca from "./EditorMarca";
import type { Marca } from "../types";
import { MOTIVOS_CABLE, textoMarca } from "../utils/estados";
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
  /** true si el color lo eligió el técnico (en sitio no es el de la norma). */
  colorManual?: boolean;
  /** Aviso de polaridad cuando el color elegido es el del polo contrario. */
  avisoColor?: string;
  /** Cambia el color; null regresa al de su tipo. Sin él (ejemplo) solo se informa. */
  onColor?: (hex: string | null) => void;
  /** Estado de campo del cable; sin onEstado (ejemplo) solo se informa. */
  estado?: Marca;
  onEstado?: (m: Marca | null) => void;
  unidadMedicion?: "V" | "dBm";
  autor?: string;
  /** Algo de campo que afecta al cable sin ser suyo: un puerto que no funciona, un equipo retirado. */
  avisoCampo?: string;
  /** Algo más al final de la tarjeta (en la beta: reportar el cable de un nodo compartido). */
  extra?: React.ReactNode;
  /** Zoom del lienzo: la tarjeta se contra-escala para leerse siempre a tamaño normal. */
  zoom?: number;
}

/** Ficha flotante del cable seleccionado: de dónde a dónde va, qué lleva y
 *  sus avisos, sin tapar el lienzo (QA-03). */
export default function TarjetaCable({ x, y, color, recorrido, funcion, voltaje, fotos, hallazgos, onEditar, onEliminar, onCerrar, colorManual, avisoColor, onColor,
  estado, onEstado, unidadMedicion, autor, avisoCampo, extra, zoom = 1 }: Props) {
  // en el teléfono se ve primero lo principal (de dónde a dónde, avisos, estado y acciones); lo demás con "Ver más"
  const [mas, setMas] = useState(Platform.OS === "web");
  const z = zoom > 0 ? zoom : 1;
  const hayMas = !!voltaje || !!fotos?.length || !!onColor || colorManual || !!extra;
  return (
    <View style={[styles.tarjeta, { left: x - ANCHO / 2, top: y + 12 / z, transform: [{ scale: 1 / z }], transformOrigin: "50% 0" }]} testID="tarjeta-cable">
      <View style={styles.fila}>
        <View style={[styles.muestra, { backgroundColor: color }]} />
        <Text style={styles.funcion}>{funcion}</Text>
        <TouchableOpacity onPress={onCerrar} accessibilityLabel="Quitar selección del cable" style={styles.cerrar}>
          <X size={14} color="#64748B" />
        </TouchableOpacity>
      </View>
      {/* con color y estado la tarjeta crece: lo de abajo se desplaza dentro de ella para no salirse del lienzo */}
      <ScrollView style={{ maxHeight: 360 }} contentContainerStyle={{ gap: 4 }}>
      <Text style={styles.recorrido}>{recorrido}</Text>
      {mas && !!voltaje && <Text style={styles.recorrido}>{voltaje}</Text>}
      {mas && fotos?.length ? <View style={styles.fotos} accessibilityLabel={`${fotos.length} fotos del cable`}>
        {fotos.map((foto, i) => <ImagePreview key={foto.id} accessibilityLabel={`Foto ${i + 1} del cable`} uri={foto.uri} imageStyle={styles.foto} compact />)}
      </View> : null}
      {hallazgos.map((h, i) => (
        <Text key={i} style={[styles.hallazgo, h.nivel === "BLOQUEO" && styles.bloqueo]}>{h.mensaje}</Text>
      ))}
      {!mas ? null : onColor ? <View style={styles.color} testID="tarjeta-cable-color">
        <Text style={styles.etiqueta}>Color: {nombreColor(color)}{colorManual ? " · cambiado a mano" : " · el de su tipo"}</Text>
        <SelectorColorCable valor={colorManual ? color : null} onCambiar={onColor} />
        {avisoColor ? <Text style={styles.hallazgo} testID="aviso-polaridad">{avisoColor}</Text> : null}
      </View> : colorManual ? <Text style={styles.etiqueta}>Color: {nombreColor(color)} · cambiado a mano</Text> : null}
      {avisoCampo ? <Text style={[styles.hallazgo, styles.bloqueo]} testID="tarjeta-cable-aviso-campo">{avisoCampo}</Text> : null}
      {onEstado ? <EditorMarca titulo="Estado del cable" marca={estado} motivos={MOTIVOS_CABLE} unidad={unidadMedicion} autor={autor}
        onCambiar={onEstado} efecto="para el análisis cuenta como desconectado" testID="estado-cable" />
        : estado ? <Text style={[styles.hallazgo, styles.bloqueo]}>{textoMarca(estado)}</Text> : null}
      {mas ? extra : null}
      {hayMas ? <TouchableOpacity style={styles.verMas} onPress={() => setMas(v => !v)} accessibilityRole="button" testID="tarjeta-cable-ver-mas">
        {mas ? <ChevronUp size={14} color="#2563EB" /> : <ChevronDown size={14} color="#2563EB" />}
        <Text style={styles.verMasTexto}>{mas ? "Ver menos" : "Ver más (color, voltaje, fotos)"}</Text>
      </TouchableOpacity> : null}
      {onEditar || onEliminar ? <View style={styles.acciones}>
        {onEditar ? <TouchableOpacity style={styles.boton} onPress={onEditar} accessibilityRole="button">
          <Pencil size={13} color="#1E3A5F" /><Text style={styles.textoBoton}>Editar</Text>
        </TouchableOpacity> : null}
        {onEliminar ? <TouchableOpacity style={styles.boton} onPress={onEliminar} accessibilityRole="button">
          <Trash2 size={13} color="#B91C1C" /><Text style={[styles.textoBoton, styles.peligro]}>Quitar cable</Text>
        </TouchableOpacity> : null}
      </View> : null}
      </ScrollView>
    </View>
  );
}

const ANCHO = 290;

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
  color: { borderTopWidth: 1, borderTopColor: "#E2E8F0", marginTop: 4, paddingTop: 6, gap: 6 },
  etiqueta: { fontSize: 11, fontWeight: "700", color: "#334155" },
  verMas: { flexDirection: "row", alignItems: "center", gap: 4, paddingVertical: 4 },
  verMasTexto: { fontSize: 12, fontWeight: "700", color: "#2563EB" },
});
