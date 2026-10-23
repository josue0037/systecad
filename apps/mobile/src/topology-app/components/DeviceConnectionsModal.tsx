import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { useDataStore } from "../store/dataStore";
import { useCatalogStore } from "../store/catalogStore";
import { Connection, ID } from "../types";
import { TopologyIcon } from "./TopologyIcon";

interface Props {
  visible: boolean;
  deviceId: ID | null;
  onClose: () => void;
  /** Sin él (lienzo de ejemplo) la lista es solo para ver. */
  onEditConnection?: (connectionId: ID) => void;
  /** cerrar el panel y resaltar el cable en el lienzo */
  onVerEnLienzo: (connectionId: ID) => void;
}

interface Row {
  c: Connection;
  farId: ID;
  localPort?: string;
  farPort?: string;
}

/** Desglose de las conexiones de un dispositivo en un panel lateral que deja
 *  ver el lienzo (QA-05): con qué equipo conecta, qué puertos usa en cada
 *  extremo, y botones para verla en el lienzo o editarla. */
export default function DeviceConnectionsModal({ visible, deviceId, onClose, onEditConnection, onVerEnLienzo }: Props) {
  const devices = useDataStore((s) => s.devices);
  const deviceModels = useDataStore((s) => s.deviceModels);
  const connections = useDataStore((s) => s.connections);
  const cableTypes = useCatalogStore((s) => s.cableTypes);
  const protocols = useCatalogStore((s) => s.protocols);

  const deviceLabel = (id: ID) => {
    const d = devices[id];
    const m = d ? deviceModels[d.modelId] : undefined;
    return m ? (m.model ? `${m.brand ?? ""} ${m.model}`.trim() : m.name) : "Dispositivo";
  };

  const rows: Row[] = deviceId
    ? Object.values(connections)
        .filter((c) => c.sourceDeviceId === deviceId || c.targetDeviceId === deviceId)
        .map((c) => {
          const isSource = c.sourceDeviceId === deviceId;
          return {
            c,
            farId: isSource ? c.targetDeviceId : c.sourceDeviceId,
            localPort: isSource ? c.sourcePort : c.targetPort,
            farPort: isSource ? c.targetPort : c.sourcePort,
          };
        })
    : [];

  const deviceName = deviceId ? deviceLabel(deviceId) : "";

  if (!visible) return null;
  return (
    <View style={styles.panel} testID="panel-conexiones">
      <View style={styles.header}>
        <TouchableOpacity onPress={onClose}>
          <Text style={styles.close}>Cerrar</Text>
        </TouchableOpacity>
        <Text style={styles.title} numberOfLines={1}>
          Conexiones · {deviceName} ({rows.length})
        </Text>
        <View style={{ width: 54 }} />
      </View>

      <ScrollView style={styles.body}>
        {rows.length === 0 ? (
          <View style={styles.emptyBox}>
            <TopologyIcon name="cable" size={44} color="#94A3B8" />
            <Text style={styles.emptyTitle}>Sin conexiones</Text>
            <Text style={styles.emptyText}>
              Este dispositivo todavía no conecta con nadie. Usa el botón "Conectar" en el lienzo y toca este
              dispositivo como origen y luego su destino.
            </Text>
          </View>
        ) : (
          rows.map(({ c, farId, localPort, farPort }) => {
            const cable = cableTypes.find((t) => t.id === c.cableTypeId);
            const proto = c.protocolId ? protocols.find((p) => p.id === c.protocolId) : undefined;
            return (
              <View key={c.id} style={styles.card}>
                <View style={styles.cardTop}>
                  <View style={[styles.dot, { backgroundColor: c.color || "#374151" }]} />
                  <Text style={styles.farName} numberOfLines={1}>
                    {c.name ? `${c.name} → ` : ""}
                    {deviceLabel(farId)}
                  </Text>
                  {proto && (
                    <View style={styles.badge}>
                      <Text style={styles.badgeText}>{proto.label}</Text>
                    </View>
                  )}
                </View>
                <Text style={styles.cableLine}>
                  {cable?.label ?? "Cable"} · disp. local: <Text style={styles.mono}>{localPort || "—"}</Text> ➜
                  remoto: <Text style={styles.mono}>{farPort || "—"}</Text>
                </Text>
                {!!c.physicalLabel && <Text style={styles.labelLine}>Etiqueta física: {c.physicalLabel}</Text>}
                <View style={styles.acciones}>
                  <TouchableOpacity style={styles.editBtn} onPress={() => onVerEnLienzo(c.id)}>
                    <Text style={styles.editText}>Ver en lienzo</Text>
                  </TouchableOpacity>
                  {onEditConnection ? <TouchableOpacity style={styles.editBtn} onPress={() => onEditConnection(c.id)}>
                    <Text style={styles.editText}>Editar</Text>
                  </TouchableOpacity> : null}
                </View>
              </View>
            );
          })
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: "absolute", top: 0, right: 0, bottom: 0, width: "100%", maxWidth: 360, zIndex: 40, elevation: 40,
    backgroundColor: "#F9FAFB", borderLeftWidth: 1, borderLeftColor: "#E5E7EB",
    shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 10,
  },
  acciones: { flexDirection: "row", gap: 16 },
  header: {
    flexDirection: "row",
    justifyContent: "space-between",
    alignItems: "center",
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    backgroundColor: "#fff",
  },
  close: { fontSize: 15, color: "#6B7280" },
  title: { fontSize: 15, fontWeight: "700", color: "#111827", flex: 1, textAlign: "center" },
  body: { flex: 1, backgroundColor: "#F9FAFB", padding: 14 },
  emptyBox: { alignItems: "center", paddingTop: 48 },
  emptyIcon: { fontSize: 44 },
  emptyTitle: { fontSize: 17, fontWeight: "800", color: "#111827", marginTop: 10 },
  emptyText: { fontSize: 13, color: "#6B7280", textAlign: "center", marginTop: 8, lineHeight: 19 },
  card: { backgroundColor: "#fff", borderRadius: 12, padding: 12, marginBottom: 10, borderWidth: 1, borderColor: "#E5E7EB" },
  cardTop: { flexDirection: "row", alignItems: "center", gap: 6 },
  dot: { width: 10, height: 10, borderRadius: 5 },
  farName: { fontSize: 13, fontWeight: "700", color: "#111827", flex: 1 },
  badge: { backgroundColor: "#EEF2FF", borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2 },
  badgeText: { fontSize: 10, color: "#4338CA", fontWeight: "700" },
  cableLine: { fontSize: 12, color: "#4B5563", marginTop: 6, lineHeight: 18 },
  mono: { fontFamily: "monospace", fontWeight: "700", color: "#111827" },
  labelLine: { fontSize: 11, color: "#6B7280", marginTop: 2 },
  editBtn: { marginTop: 10, alignSelf: "flex-start" },
  editText: { fontSize: 12, fontWeight: "700", color: "#2563EB" },
});
