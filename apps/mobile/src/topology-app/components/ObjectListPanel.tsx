import React from "react";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView } from "react-native";
import { Building, Container, Connection, DeviceInstance, DeviceModel, CatalogEntry, ID } from "../types";
import { TopologyIcon } from "./TopologyIcon";
import { List, X } from "lucide-react-native";

interface Props {
  buildings: Record<ID, Building>;
  containers: Record<ID, Container>;
  devices: Record<ID, DeviceInstance>;
  connections: Record<ID, Connection>;
  deviceModels: Record<ID, DeviceModel>;
  containerTypes: CatalogEntry[];
  /** resuelve el icono de un dispositivo a partir de su modelo */
  deviceIcon: (modelId: ID) => string;
  /** abre el menú de acciones de un objeto (o edita si es un edificio) */
  onSelect: (type: "building" | "container" | "device", id: ID) => void;
  onEditConnection: (connectionId: ID) => void;
  onClose: () => void;
}

function SectionTitle({ children, count }: { children: React.ReactNode; count: number }) {
  if (count === 0) return null;
  return (
    <Text style={styles.sectionTitle}>
      {children} <Text style={styles.count}>· {count}</Text>
    </Text>
  );
}

function Row({ icon, title, subtitle, onPress }: { icon: string; title: string; subtitle?: string; onPress: () => void }) {
  return (
    <TouchableOpacity style={styles.row} onPress={onPress} activeOpacity={0.7}>
      <View style={{ width: 24 }}><TopologyIcon name={icon} size={17} /></View>
      <View style={{ flex: 1 }}>
        <Text style={styles.rowTitle} numberOfLines={1}>
          {title}
        </Text>
        {!!subtitle && (
          <Text style={styles.rowSub} numberOfLines={1}>
            {subtitle}
          </Text>
        )}
      </View>
    </TouchableOpacity>
  );
}

/** Panel lateral con todos los elementos del lienzo (edificios, contenedores,
 *  dispositivos y conexiones). Al tocar un elemento abre su menú de acciones;
 *  al tocar una conexión abre sus atributos. */
export default function ObjectListPanel({
  buildings,
  containers,
  devices,
  connections,
  deviceModels,
  containerTypes,
  deviceIcon,
  onSelect,
  onEditConnection,
  onClose,
}: Props) {
  const buildingsList = Object.values(buildings);
  const containersList = Object.values(containers);
  const devicesList = Object.values(devices);
  const connectionsList = Object.values(connections);

  const deviceLabel = (id: ID) => {
    const m = devices[id] ? deviceModels[devices[id].modelId] : undefined;
    return m ? m.name : "Dispositivo";
  };

  const deviceParent = (d: DeviceInstance) => {
    if (d.containerId) return `en ${containers[d.containerId]?.name ?? "contenedor"}`;
    if (d.buildingId) return `en ${buildings[d.buildingId]?.name ?? "edificio"}`;
    return "en el lienzo";
  };

  return (
    <View style={styles.panel}>
      <View style={styles.panelBar}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}><List size={17} color="#111827" /><Text style={styles.panelTitle}>Elementos</Text></View>
        <TouchableOpacity onPress={onClose} style={styles.closeBtn}>
          <X size={16} color="#4338CA" />
        </TouchableOpacity>
      </View>
      <ScrollView style={{ flex: 1 }}>
        <SectionTitle count={buildingsList.length}>Edificios</SectionTitle>
        {buildingsList.map((b) => (
          <Row key={b.id} icon="building" title={b.name} subtitle="Edificio" onPress={() => onSelect("building", b.id)} />
        ))}

        <SectionTitle count={containersList.length}>Contenedores</SectionTitle>
        {containersList.map((c) => {
          const t = containerTypes.find((x) => x.id === c.typeId);
          return (
            <Row
              key={c.id}
              icon={t?.icon ?? "server"}
              title={c.name}
              subtitle={c.buildingId ? `en ${buildings[c.buildingId]?.name ?? "edificio"}` : "en el lienzo"}
              onPress={() => onSelect("container", c.id)}
            />
          );
        })}

        <SectionTitle count={devicesList.length}>Dispositivos</SectionTitle>
        {devicesList.map((d) => (
          <Row
            key={d.id}
            icon={deviceIcon(d.modelId)}
            title={deviceLabel(d.id)}
            subtitle={deviceParent(d)}
            onPress={() => onSelect("device", d.id)}
          />
        ))}

        <SectionTitle count={connectionsList.length}>Conexiones</SectionTitle>
        {connectionsList.map((c) => (
          <Row
            key={c.id}
            icon="cable"
            title={c.name || `${deviceLabel(c.sourceDeviceId)} ➜ ${deviceLabel(c.targetDeviceId)}`}
            subtitle={
              [c.sourcePort, c.targetPort].filter(Boolean).length > 0
                ? `${c.sourcePort || "—"} ➜ ${c.targetPort || "—"}`
                : "ver atributos"
            }
            onPress={() => onEditConnection(c.id)}
          />
        ))}
        {connectionsList.length === 0 && devicesList.length > 0 && (
          <Text style={styles.hint}>Toca "Conectar" en la barra superior para crear cables.</Text>
        )}
        {buildingsList.length === 0 && containersList.length === 0 && devicesList.length === 0 && (
          <Text style={styles.hint}>El lienzo está vacío. Da doble tap o deja presionado el lienzo para empezar.</Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: "absolute",
    right: 8,
    top: 96,
    width: 250,
    maxHeight: "85%",
    backgroundColor: "#fff",
    borderRadius: 14,
    borderWidth: 1,
    borderColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOpacity: 0.18,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 4 },
    elevation: 8,
    overflow: "hidden",
    zIndex: 30,
  },
  panelBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 12,
    paddingVertical: 10,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
  },
  panelTitle: { fontSize: 13, fontWeight: "800", color: "#111827" },
  closeBtn: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  closeText: { color: "#4338CA", fontWeight: "800", fontSize: 13 },
  sectionTitle: { fontSize: 11, fontWeight: "800", color: "#6B7280", textTransform: "uppercase", marginTop: 12, marginBottom: 4, paddingHorizontal: 12 },
  count: { color: "#9CA3AF", fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 8, paddingHorizontal: 12, gap: 8 },
  rowIcon: { fontSize: 16, width: 24 },
  rowTitle: { fontSize: 13, fontWeight: "600", color: "#111827" },
  rowSub: { fontSize: 10, color: "#9CA3AF", marginTop: 1 },
  hint: { fontSize: 11, color: "#9CA3AF", fontStyle: "italic", paddingHorizontal: 12, paddingVertical: 10, lineHeight: 16 },
});
