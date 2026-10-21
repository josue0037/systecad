import React, { useEffect, useState } from "react";
import { Modal, Pressable, ScrollView, StyleSheet, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { ChevronDown, ChevronUp, FolderOpen, RefreshCw, Sparkles, TrendingUp, Wrench, X } from "lucide-react-native";
import { compararVersion, type TipoCambio, type Version } from "./novedades-formato";
import { ACTUAL, COMMIT, NOVEDADES, type Actualizacion } from "./novedades";

const TIPOS: Record<TipoCambio, { texto: string; color: string; fondo: string; Icono: typeof Sparkles }> = {
  nuevo: { texto: "Nuevo", color: "#047857", fondo: "#D1FAE5", Icono: Sparkles },
  mejora: { texto: "Mejora", color: "#1D4ED8", fondo: "#DBEAFE", Icono: TrendingUp },
  correccion: { texto: "Corrección", color: "#B45309", fondo: "#FEF3C7", Icono: Wrench },
};
const MESES = ["ene", "feb", "mar", "abr", "may", "jun", "jul", "ago", "sep", "oct", "nov", "dic"];

/** "2026-10-21" → "21 oct 2026" sin depender de la zona horaria del teléfono. */
export function fechaCorta(fecha: string) {
  const [a, m, d] = fecha.split("-").map(Number);
  return `${d} ${MESES[m - 1] ?? ""} ${a}`;
}

interface TarjetaProps {
  v: Version;
  etiqueta?: "nuevo" | "pendiente";
  abierta: boolean;
  onAlternar: () => void;
  children?: React.ReactNode;
}

/** Una versión: título → resumen → "Ver más detalle", que despliega cada cambio. */
function TarjetaVersion({ v, etiqueta, abierta, onAlternar, children }: TarjetaProps) {
  const Flecha = abierta ? ChevronUp : ChevronDown;
  return <View style={[styles.tarjeta, etiqueta === "pendiente" && styles.tarjetaPendiente]} testID={`novedad-${v.version}`}>
    <View style={styles.fila}>
      <Text style={styles.version}>v{v.version} · {fechaCorta(v.fecha)}</Text>
      {etiqueta === "nuevo" ? <Text style={[styles.insignia, { color: "#1D4ED8", backgroundColor: "#DBEAFE" }]}>Sin leer</Text> : null}
      {etiqueta === "pendiente" ? <Text style={[styles.insignia, { color: "#3730A3", backgroundColor: "#E0E7FF" }]}>Disponible al recargar</Text> : null}
    </View>
    <Text style={styles.tituloVersion}>{v.titulo}</Text>
    <Text style={styles.resumen}>{v.resumen}</Text>
    <TouchableOpacity onPress={onAlternar} accessibilityRole="button" accessibilityState={{ expanded: abierta }} testID={`novedad-detalle-${v.version}`} style={styles.verMas}>
      <Text style={styles.verMasTexto}>{abierta ? "Ocultar detalle" : "Ver más detalle"}</Text>
      <Flecha size={16} color="#1D4ED8" />
    </TouchableOpacity>
    {abierta ? <View style={styles.detalle}>
      {v.detalle.map((c, i) => {
        const { texto, color, fondo, Icono } = TIPOS[c.tipo];
        return <View key={i} style={styles.cambio}>
          <View style={[styles.tipo, { backgroundColor: fondo }]}>
            <Icono size={12} color={color} />
            <Text style={[styles.tipoTexto, { color }]}>{texto}</Text>
          </View>
          <Text style={styles.cambioTexto}>{c.texto}</Text>
        </View>;
      })}
    </View> : null}
    {children}
  </View>;
}

interface Props {
  visible: boolean;
  /** Última versión que el técnico ya había visto al abrir: las posteriores llevan "Sin leer". */
  vista: string | null;
  /** Versión publicada que esta pestaña todavía no carga. */
  actualizacion: Actualizacion | null;
  /** Qué versión llega desplegada (la que pidió "Ver más detalle" desde un aviso). */
  abrir?: string | null;
  onCerrar: () => void;
  onRecargar: () => void;
  onArchivo: () => void;
}

/** Apartado Novedades: qué cambió en cada versión, de la más nueva a la más vieja. */
export default function NovedadesBeta({ visible, vista, actualizacion, abrir, onCerrar, onRecargar, onArchivo }: Props) {
  const ancha = useWindowDimensions().width > 600;
  const [abiertas, setAbiertas] = useState<Set<string>>(new Set());
  useEffect(() => { if (visible) setAbiertas(new Set(abrir ? [abrir] : [])); }, [visible, abrir]);
  const alternar = (version: string) => setAbiertas(previas => {
    const siguientes = new Set(previas);
    if (siguientes.has(version)) siguientes.delete(version); else siguientes.add(version);
    return siguientes;
  });
  const nueva = actualizacion?.version;

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    <Pressable style={[styles.fondo, ancha && styles.fondoAncho]} onPress={onCerrar} accessibilityLabel="Cerrar">
      <Pressable style={[styles.hoja, ancha && styles.hojaAncha]} testID="novedades" onPress={() => { /* que el toque no cierre */ }}>
        <View style={styles.encabezado}>
          <Sparkles size={20} color="#1D4ED8" />
          <Text style={styles.titulo}>Novedades</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar" testID="novedades-cerrar" style={styles.cerrar}>
            <X size={18} color="#374151" />
          </TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ gap: 12, paddingBottom: 8 }}>
          {nueva ? <TarjetaVersion v={nueva} etiqueta="pendiente" abierta={abiertas.has(nueva.version)} onAlternar={() => alternar(nueva.version)}>
            {actualizacion.pierdeSesion ? <Text style={styles.advertencia}>Esta versión guarda la topología de otra forma: expórtala con Archivo antes de recargar o se perderá.</Text> : null}
            <View style={styles.acciones}>
              {actualizacion.pierdeSesion ? <TouchableOpacity onPress={onArchivo} accessibilityRole="button" style={styles.secundario}>
                <FolderOpen size={16} color="#1D4ED8" />
                <Text style={styles.secundarioTexto}>Archivo</Text>
              </TouchableOpacity> : null}
              <TouchableOpacity onPress={onRecargar} accessibilityRole="button" testID="novedades-recargar" style={styles.principal}>
                <RefreshCw size={16} color="#fff" />
                <Text style={styles.principalTexto}>Recargar</Text>
              </TouchableOpacity>
            </View>
          </TarjetaVersion> : null}
          {NOVEDADES.map(v => <TarjetaVersion key={v.version} v={v} abierta={abiertas.has(v.version)} onAlternar={() => alternar(v.version)}
            etiqueta={!vista || compararVersion(v.version, vista) > 0 ? "nuevo" : undefined} />)}
        </ScrollView>
        <Text style={styles.pie} testID="novedades-instalada">Versión instalada: v{ACTUAL.version} · {COMMIT}</Text>
      </Pressable>
    </Pressable>
  </Modal>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(15,23,42,0.5)", justifyContent: "flex-end" },
  fondoAncho: { justifyContent: "center", alignItems: "center", padding: 24 },
  hoja: { maxHeight: "88%", backgroundColor: "#fff", borderTopLeftRadius: 16, borderTopRightRadius: 16, padding: 16, paddingBottom: 20, gap: 12 },
  hojaAncha: { width: "100%", maxWidth: 560, borderRadius: 16 },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8 },
  titulo: { flex: 1, fontSize: 18, fontWeight: "800", color: "#111827" },
  cerrar: { minWidth: 44, minHeight: 44, alignItems: "center", justifyContent: "center" },
  tarjeta: { borderWidth: 1, borderColor: "#E5E7EB", borderRadius: 12, padding: 14, gap: 6 },
  tarjetaPendiente: { borderColor: "#A5B4FC", backgroundColor: "#EEF2FF" },
  fila: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  version: { fontSize: 12, color: "#6B7280", fontWeight: "700" },
  insignia: { fontSize: 11, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  tituloVersion: { fontSize: 16, fontWeight: "800", color: "#111827" },
  resumen: { fontSize: 14, color: "#374151", lineHeight: 20 },
  verMas: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", minHeight: 40 },
  verMasTexto: { color: "#1D4ED8", fontWeight: "700" },
  detalle: { gap: 10, paddingTop: 2 },
  cambio: { gap: 4 },
  tipo: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  tipoTexto: { fontSize: 11, fontWeight: "800" },
  cambioTexto: { fontSize: 14, color: "#374151", lineHeight: 20 },
  advertencia: { color: "#92400E", backgroundColor: "#FEF3C7", padding: 8, borderRadius: 8, fontSize: 13 },
  acciones: { flexDirection: "row", gap: 8, justifyContent: "flex-end", flexWrap: "wrap" },
  principal: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, backgroundColor: "#1D4ED8" },
  principalTexto: { color: "#fff", fontWeight: "800" },
  secundario: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: "#BFDBFE", backgroundColor: "#fff" },
  secundarioTexto: { color: "#1D4ED8", fontWeight: "700" },
  pie: { fontSize: 12, color: "#6B7280", textAlign: "center" },
});
