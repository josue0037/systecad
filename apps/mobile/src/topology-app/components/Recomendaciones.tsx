import React, { useState } from "react";
import { Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { ChevronDown, ChevronUp, X } from "lucide-react-native";
import type { EstadoPaso, FaseRecomendacion, PasoRecomendado, Peligro, Recomendaciones as Datos } from "@compuzells/core";

interface Props {
  visible: boolean;
  datos: Datos;
  onClose: () => void;
  onVerEjemplo?: () => void;
  /** Guía en el lienzo: resalta los bornes del paso que sigue y avanza sola. */
  onGuia?: () => void;
  /** Marca en el lienzo qué se queda sin energía al quitar el equipo de un paso de "Antes de desconectar". */
  onSimular?: (paso: PasoRecomendado) => void;
}

export const SECCIONES: { fase: FaseRecomendacion; titulo: string }[] = [
  { fase: "preparar", titulo: "Antes de empezar" },
  { fase: "conectar", titulo: "Por dónde empezar" },
  { fase: "energizar", titulo: "Energizar" },
  { fase: "desconectar", titulo: "Antes de desconectar" },
];
/** Se numeran las conexiones (las notas del manual van entre ellas sin número) y cada equipo al desconectar. */
export const numerar = (pasos: PasoRecomendado[], fase: FaseRecomendacion): [PasoRecomendado, number | undefined][] => {
  let n = 0;
  return pasos.map(p => [p, fase === "desconectar" || (fase === "conectar" && p.estado !== "info") ? ++n : undefined]);
};
export const PELIGROS: Record<Peligro, { icono: string; texto: string }> = {
  corto: { icono: "⚡", texto: "Riesgo de corto" },
  sobrecarga: { icono: "🔥", texto: "Riesgo de sobrecarga" },
  polaridad: { icono: "±", texto: "Cuida la polaridad" },
  "voltaje-fv": { icono: "☀️", texto: "Voltaje de paneles" },
  laser: { icono: "👁", texto: "Láser" },
  descarga: { icono: "🔋", texto: "Descarga de batería" },
};
export const ESTADOS: Record<EstadoPaso, { marca: string; color: string; fondo: string; texto: string }> = {
  hecho: { marca: "✓", color: "#047857", fondo: "#D1FAE5", texto: "Hecho" },
  pendiente: { marca: "○", color: "#6B7280", fondo: "#F3F4F6", texto: "Pendiente" },
  revisar: { marca: "!", color: "#B45309", fondo: "#FEF3C7", texto: "Revisa este paso" },
  info: { marca: "•", color: "#1D4ED8", fondo: "#EFF6FF", texto: "" },
};

/** "¿Qué pasa si lo quito?": abre la simulación en el lienzo. */
export function BotonSimular({ paso, onPress }: { paso: PasoRecomendado; onPress: () => void }) {
  return <TouchableOpacity onPress={onPress} accessibilityRole="button" style={styles.simular} testID={`simular-${paso.id}`}>
    <Text style={styles.simularTexto}>¿Qué pasa si lo quito?</Text>
  </TouchableOpacity>;
}

/** Hoja del botón "!": el orden para conectar y desconectar lo que hay en el lienzo, según los manuales. */
export default function Recomendaciones({ visible, datos, onClose, onVerEjemplo, onGuia, onSimular }: Props) {
  const conexiones = datos.pasos.filter(p => p.fase === "conectar" && p.estado !== "info");
  const hechas = conexiones.filter(p => p.estado === "hecho").length;
  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.fondo}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar recomendaciones" />
        <View style={styles.hoja} testID="recomendaciones">
          <View style={styles.encabezado}>
            <View style={styles.signo}><Text style={styles.signoTexto}>!</Text></View>
            <Text style={styles.titulo}>Cómo conectar</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar} testID="recomendaciones-cerrar">
              <X size={18} color="#374151" />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 14, gap: 14 }}>
            {datos.vacio ? <View style={styles.caja} testID="recomendaciones-vacio">
              <Text style={styles.linea}>Agrega al lienzo los equipos que vas a instalar, por ejemplo un panel, un controlador y una batería, y aquí verás en qué orden se conectan.</Text>
              {onVerEjemplo ? <TouchableOpacity onPress={() => { onClose(); onVerEjemplo(); }} accessibilityRole="button" style={styles.boton} testID="recomendaciones-ejemplo">
                <Text style={styles.botonTexto}>Ver ejemplo</Text>
              </TouchableOpacity> : null}
            </View> : !datos.pasos.length ? <View style={styles.caja}>
              <Text style={styles.linea}>Por ahora las recomendaciones cubren el sistema solar, los inversores, los cargadores y los adaptadores PoE, más las notas de los radios y routers que tienen manual en la app. Agrega alguno de esos equipos para ver sus pasos.</Text>
            </View> : <>
              {conexiones.length ? <Text style={styles.progreso} testID="recomendaciones-progreso">
                {hechas} de {conexiones.length} pasos de conexión listos
              </Text> : null}
              {onGuia && datos.pendientes ? <TouchableOpacity onPress={() => { onClose(); onGuia(); }} accessibilityRole="button" style={styles.botonGuia} testID="recomendaciones-guia">
                <Text style={styles.botonGuiaTexto}>Guíame en el lienzo</Text>
              </TouchableOpacity> : null}
              {SECCIONES.map(s => {
                const pasos = datos.pasos.filter(p => p.fase === s.fase);
                if (!pasos.length) return null;
                return <View key={s.fase} style={{ gap: 8 }} testID={`recomendaciones-${s.fase}`}>
                  <Text style={styles.seccion}>{s.titulo}</Text>
                  {numerar(pasos, s.fase).map(([p, numero]) => <Paso key={p.id} paso={p} numero={numero}
                    onSimular={onSimular && s.fase === "desconectar" ? () => { onClose(); onSimular(p); } : undefined} />)}
                </View>;
              })}
            </>}
            <Text style={styles.aviso}>Estas recomendaciones salen de los manuales del proveedor. No sustituyen al manual ni a la supervisión del encargado.</Text>
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

function Paso({ paso, numero, onSimular }: { paso: PasoRecomendado; numero?: number; onSimular?: () => void }) {
  const [abierto, setAbierto] = useState(false);
  const estado = ESTADOS[paso.estado];
  const peligro = paso.peligro ? PELIGROS[paso.peligro] : undefined;
  const Flecha = abierto ? ChevronUp : ChevronDown;
  return <View style={[styles.paso, paso.estado === "revisar" && styles.pasoRevisar]} testID={`paso-${paso.id}`}>
    <View style={{ flexDirection: "row", gap: 10 }}>
      <View style={[styles.marca, { backgroundColor: estado.fondo }]} accessibilityLabel={estado.texto || undefined}>
        <Text style={[styles.marcaTexto, { color: estado.color }]}>{paso.estado === "info" && numero ? numero : estado.marca}</Text>
      </View>
      <View style={{ flex: 1, gap: 4 }}>
        <Text style={[styles.linea, paso.estado === "hecho" && { color: "#6B7280" }]}>
          {numero && paso.estado !== "info" ? `${numero}. ` : ""}{peligro ? `${peligro.icono} ` : ""}{paso.texto}
        </Text>
        {paso.sinEnergia?.length ? <Text style={styles.sinEnergia}>Se quedan sin energía: {paso.sinEnergia.join(", ")}.</Text> : null}
        {paso.porQue ? <TouchableOpacity onPress={() => setAbierto(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: abierto }} style={styles.porQue} testID={`porque-${paso.id}`}>
          <Text style={styles.porQueTexto}>¿Por qué?</Text><Flecha size={14} color="#1D4ED8" />
        </TouchableOpacity> : null}
        {abierto && paso.porQue ? <Text style={styles.explicacion}>{paso.porQue}</Text> : null}
        {paso.fueraDeOrden ? <Text style={styles.fueraDeOrden} testID={`fuera-de-orden-${paso.id}`}>Fuera de orden</Text> : null}
        {onSimular ? <BotonSimular paso={paso} onPress={onSimular} /> : null}
        {paso.fuente ? <Text style={styles.fuente}>Fuente: {paso.fuente}</Text> : null}
      </View>
    </View>
  </View>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "flex-end", alignItems: "center" },
  hoja: { width: "100%", maxWidth: 560, maxHeight: "88%", backgroundColor: "#F9FAFB", borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: "hidden" },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  signo: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#F59E0B", alignItems: "center", justifyContent: "center" },
  signoTexto: { color: "#fff", fontWeight: "900", fontSize: 15 },
  titulo: { flex: 1, fontSize: 16, fontWeight: "800", color: "#111827" },
  cerrar: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  progreso: { color: "#374151", fontWeight: "700" },
  seccion: { fontWeight: "800", color: "#111827", fontSize: 15 },
  caja: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, gap: 10 },
  paso: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 10 },
  pasoRevisar: { borderColor: "#F59E0B", backgroundColor: "#FFFBEB" },
  marca: { width: 24, height: 24, borderRadius: 12, alignItems: "center", justifyContent: "center" },
  marcaTexto: { fontWeight: "800", fontSize: 13 },
  linea: { color: "#1F2937", fontSize: 14, lineHeight: 20 },
  sinEnergia: { color: "#92400E", fontSize: 13 },
  porQue: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start", minHeight: 28 },
  porQueTexto: { color: "#1D4ED8", fontWeight: "700", fontSize: 13 },
  explicacion: { color: "#374151", fontSize: 13, backgroundColor: "#EFF6FF", padding: 8, borderRadius: 6 },
  fuente: { color: "#6B7280", fontSize: 12 },
  aviso: { color: "#6B7280", fontSize: 12, textAlign: "center" },
  botonGuia: { minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "#1D4ED8" },
  botonGuiaTexto: { color: "#fff", fontWeight: "800" },
  simular: { alignSelf: "flex-start", minHeight: 32, justifyContent: "center", paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "#FCA5A5", backgroundColor: "#FEF2F2" },
  simularTexto: { color: "#B91C1C", fontWeight: "700", fontSize: 13 },
  fueraDeOrden: { alignSelf: "flex-start", fontSize: 11, fontWeight: "800", color: "#B45309", backgroundColor: "#FEF3C7", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, overflow: "hidden" },
  boton: { minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FCD34D", backgroundColor: "#FEF3C7" },
  botonTexto: { color: "#B45309", fontWeight: "700" },
});
