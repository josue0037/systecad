// Lo hecho sin internet que espera para mandarse: reportes, observaciones y
// solicitudes de cambio. Si el nodo cambió mientras no había red, aquí (y en
// el aviso de arriba) se elige: mandarlo así, cambiarlo antes o descartarlo.
import React, { useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { CloudOff, RefreshCw, X } from "lucide-react-native";
import { confirmar } from "../lib/confirm";
import { nombreEnvio, textoEstado, versionDe, type EnvioPendiente } from "./cola";

const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

export interface AccionesPendiente {
  onMandarAsi: (e: EnvioPendiente) => Promise<void>;
  onCambiar: (e: EnvioPendiente) => Promise<void>;
  onDescartar: (e: EnvioPendiente) => Promise<void>;
}

/** Los tres botones de un envío cuyo nodo cambió (también en el aviso de arriba). */
export function BotonesCambio({ e, acciones, compacto }: { e: EnvioPendiente; acciones: AccionesPendiente; compacto?: boolean }) {
  const [ocupado, setOcupado] = useState(false);
  const hacer = (f: () => Promise<void>) => async () => { setOcupado(true); try { await f(); } finally { setOcupado(false); } };
  const descartar = () => {
    if (!confirmar(e.tipo === "aviso" ? "¿Descartar este reporte? Se borra de este dispositivo sin mandarse."
      : "¿Quitar esta solicitud de la cola? Tu borrador se queda en este navegador para mandarlo después.")) return Promise.resolve();
    return acciones.onDescartar(e);
  };
  return <View style={styles.fila}>
    <TouchableOpacity disabled={ocupado} onPress={hacer(() => acciones.onMandarAsi(e))} accessibilityRole="button" style={[styles.principal, ocupado && { opacity: 0.5 }]}
      testID={`pendiente-mandar-${e.id}`}>
      <Text style={styles.textoBlanco}>{compacto ? "Mandar así" : `Mandar así (versión ${versionDe(e)})`}</Text>
    </TouchableOpacity>
    <TouchableOpacity disabled={ocupado} onPress={hacer(() => acciones.onCambiar(e))} accessibilityRole="button" style={styles.secundario} testID={`pendiente-cambiar-${e.id}`}>
      <Text style={styles.textoAzul}>{e.tipo === "aviso" ? "Cambiar reporte antes" : "Revisar sobre la versión nueva"}</Text>
    </TouchableOpacity>
    <TouchableOpacity disabled={ocupado} onPress={hacer(descartar)} accessibilityRole="button" style={styles.secundario} testID={`pendiente-descartar-${e.id}`}>
      <Text style={styles.textoRojo}>Descartar</Text>
    </TouchableOpacity>
    {ocupado ? <ActivityIndicator color="#6B7280" /> : null}
  </View>;
}

export default function PanelPendientes({ visible, cola, enLinea, acciones, onReintentar, onCerrar }: {
  visible: boolean; cola: EnvioPendiente[]; enLinea: boolean; acciones: AccionesPendiente;
  onReintentar: () => Promise<void>; onCerrar: () => void;
}) {
  const [revisando, setRevisando] = useState(false);
  const reintentar = async () => { setRevisando(true); try { await onReintentar(); } finally { setRevisando(false); } };
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    <View style={styles.fondo}>
      <View style={styles.hoja} testID="panel-pendientes">
        <View style={styles.encabezado}>
          <Text style={styles.titulo}>Por enviar ({cola.length})</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar} testID="panel-pendientes-cerrar"><X size={18} color="#374151" /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
          <View style={[styles.fila, { alignItems: "flex-start" }]}>
            {enLinea ? null : <CloudOff size={16} color="#92400E" />}
            <Text style={[styles.meta, { flex: 1 }]}>{enLinea
              ? "Hay internet. Lo que espera se manda solo; si el nodo cambió mientras no tenías señal, elige qué hacer."
              : "No hay internet. Esto está guardado en este dispositivo y se manda solo cuando vuelva la señal. No cierres sesión: se borraría."}</Text>
          </View>
          {enLinea && cola.some(e => e.estado === "esperando" || e.estado === "sesion") ? <TouchableOpacity onPress={() => void reintentar()} disabled={revisando}
            accessibilityRole="button" style={[styles.secundario, { alignSelf: "flex-start" }]} testID="pendientes-reintentar">
            {revisando ? <ActivityIndicator color="#1D4ED8" /> : <RefreshCw size={15} color="#1D4ED8" />}
            <Text style={styles.textoAzul}>Mandar ahora</Text>
          </TouchableOpacity> : null}
          {cola.length === 0 ? <Text style={styles.meta}>No hay nada pendiente.</Text> : null}
          {cola.map(e => <View key={e.id} style={[styles.tarjeta, e.estado === "cambio" && styles.tarjetaCambio, e.estado === "error" && styles.tarjetaError]} testID={`pendiente-${e.id}`}>
            <Text style={styles.nombre}>{e.nombreNodo} · {e.tipo === "aviso" ? (e.cuerpo.tipo === "reporte" ? "Reporte" : "Observación") : "Solicitud de cambio"}</Text>
            <Text style={styles.texto} numberOfLines={3}>{e.tipo === "aviso" ? e.cuerpo.texto : e.cuerpo.texto || nombreEnvio(e)}</Text>
            <Text style={styles.meta}>Hecho {fecha(e.creado)} sobre la versión {versionDe(e)}{e.tipo === "aviso" && e.cuerpo.objetivoNombre ? ` · ${e.cuerpo.objetivoNombre}` : ""}</Text>
            <Text style={[styles.meta, { fontWeight: "700", color: e.estado === "esperando" ? "#475569" : "#9A3412" }]}>{textoEstado(e)}</Text>
            {e.estado === "cambio" ? <BotonesCambio e={e} acciones={acciones} />
              : <View style={styles.fila}>
                {e.estado === "error" ? <TouchableOpacity onPress={() => void acciones.onMandarAsi(e)} accessibilityRole="button" style={styles.secundario}>
                  <Text style={styles.textoAzul}>Intentar otra vez</Text>
                </TouchableOpacity> : null}
                {e.estado === "sesion" ? <TouchableOpacity onPress={() => { if (typeof location !== "undefined") location.assign("/entrar"); }} accessibilityRole="button" style={styles.principal}>
                  <Text style={styles.textoBlanco}>Entrar otra vez</Text>
                </TouchableOpacity> : null}
                <TouchableOpacity onPress={() => { if (confirmar("¿Quitar esto de la cola? No se mandará.")) void acciones.onDescartar(e); }} accessibilityRole="button" style={styles.secundario}
                  testID={`pendiente-quitar-${e.id}`}>
                  <Text style={styles.textoRojo}>Quitar</Text>
                </TouchableOpacity>
              </View>}
          </View>)}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "center", alignItems: "center", padding: 12 },
  hoja: { width: "100%", maxWidth: 560, maxHeight: "90%", backgroundColor: "#F9FAFB", borderRadius: 14, overflow: "hidden" },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  titulo: { flex: 1, fontSize: 16, fontWeight: "800", color: "#111827" },
  cerrar: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  tarjeta: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 10, gap: 6 },
  tarjetaCambio: { borderColor: "#FDBA74", backgroundColor: "#FFF7ED" },
  tarjetaError: { borderColor: "#FCA5A5" },
  nombre: { fontWeight: "800", color: "#111827" },
  texto: { color: "#1F2937", fontSize: 13 },
  meta: { color: "#6B7280", fontSize: 12 },
  fila: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 8 },
  principal: { minHeight: 40, paddingHorizontal: 12, borderRadius: 8, backgroundColor: "#C2410C", justifyContent: "center" },
  secundario: { minHeight: 40, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: "#D1D5DB", backgroundColor: "#fff", flexDirection: "row", alignItems: "center", gap: 6 },
  textoBlanco: { color: "#fff", fontWeight: "800" },
  textoAzul: { color: "#1D4ED8", fontWeight: "700" },
  textoRojo: { color: "#B91C1C", fontWeight: "700" },
});
