import React, { useState, useMemo } from "react";
import { useEsperado } from "../utils/useEsperado";
import { View, Text, TouchableOpacity, StyleSheet, ScrollView, TextInput } from "react-native";
import { Building, Container, Connection, DeviceInstance, DeviceModel, CatalogEntry, ID } from "../types";
import { TopologyIcon } from "./TopologyIcon";
import { List, X, Search } from "lucide-react-native";

interface Props {
  buildings: Record<ID, Building>;
  containers: Record<ID, Container>;
  devices: Record<ID, DeviceInstance>;
  connections: Record<ID, Connection>;
  deviceModels: Record<ID, DeviceModel>;
  containerTypes: CatalogEntry[];
  /** resuelve el icono de un dispositivo a partir de su modelo */
  deviceIcon: (modelId: ID) => string;
  /** centra y resalta el objeto en el lienzo */
  onSelect: (type: "building" | "container" | "device", id: ID) => void;
  onLocateConnection: (connectionId: ID) => void;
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

/**
 * RightCatalogOverlay: Panel lateral profesional con buscador
 * Sustituye al antiguo ObjectListPanel flotante.
 */
export default function RightCatalogOverlay({
  buildings,
  containers,
  devices,
  connections,
  deviceModels,
  containerTypes,
  deviceIcon,
  onSelect,
  onLocateConnection,
  onClose,
}: Props) {
  const [searchQuery, setSearchQuery] = useState("");
  const busqueda = useEsperado(searchQuery);
  const [filter, setFilter] = useState<"all" | "building" | "container" | "device" | "connection">("all");

  // --- Filtrado y Ordenamiento de datos ---
  const filteredBuildings = useMemo(() =>
    Object.values(buildings)
      .filter(b => (filter === "all" || filter === "building") && b.name.toLowerCase().includes(busqueda.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name)),
  [buildings, busqueda, filter]);

  const filteredContainers = useMemo(() =>
    Object.values(containers)
      .filter(c => (filter === "all" || filter === "container") && c.name.toLowerCase().includes(busqueda.toLowerCase()))
      .sort((a, b) => a.name.localeCompare(b.name)),
  [containers, busqueda, filter]);

  const filteredDevices = useMemo(() =>
    Object.values(devices)
      .filter(d => {
        if (filter !== "all" && filter !== "device") return false;
        const model = deviceModels[d.modelId];
        return (model?.name || "").toLowerCase().includes(busqueda.toLowerCase());
      })
      .sort((a, b) => {
        const nameA = deviceModels[a.modelId]?.name || "";
        const nameB = deviceModels[b.modelId]?.name || "";
        return nameA.localeCompare(nameB);
      }),
  [devices, deviceModels, busqueda, filter]);

  const filteredConnections = useMemo(() =>
    Object.values(connections)
      .filter(c => (filter === "all" || filter === "connection") && (c.name || "").toLowerCase().includes(busqueda.toLowerCase()))
      .sort((a, b) => (a.name || "").localeCompare(b.name || "")),
  [connections, busqueda, filter]);

  const deviceLabel = (id: ID) => {
    const m = devices[id] ? deviceModels[devices[id].modelId] : undefined;
    return m ? (m.model ? `${m.brand ?? ""} ${m.model}`.trim() : m.name) : "Dispositivo";
  };

  const deviceParent = (d: DeviceInstance) => {
    if (d.containerId) return `en ${containers[d.containerId]?.name ?? "contenedor"}`;
    if (d.buildingId) return `en ${buildings[d.buildingId]?.name ?? "edificio"}`;
    return "en el lienzo";
  };

  return (
    <View testID="canvas-catalog" style={styles.panel}>
      <View style={styles.panelBar}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
          <List size={17} color="#111827" />
          <Text style={styles.panelTitle}>Elementos</Text>
        </View>
        <TouchableOpacity accessibilityLabel="Cerrar elementos" onPress={onClose} style={styles.closeBtn}>
          <X size={16} color="#4338CA" />
        </TouchableOpacity>
      </View>

      {/* Buscador integrado */}
      <View style={styles.searchContainer}>
        <Search size={16} color="#9CA3AF" style={styles.searchIcon} />
        <TextInput
          style={styles.searchInput}
          placeholder="Buscar elemento..."
          value={searchQuery}
          onChangeText={setSearchQuery}
          placeholderTextColor="#9CA3AF"
        />
      </View>

      {/* Filtros Rápidos */}
      <View style={styles.filterContainer}>
        {(["all", "building", "container", "device", "connection"] as const).map((f) => (
          <TouchableOpacity
            key={f}
            onPress={() => setFilter(f)}
            style={[styles.filterBtn, filter === f && styles.filterBtnActive]}
          >
            <Text style={[styles.filterBtnText, filter === f && styles.filterBtnTextActive]}>
              {f === "all" ? "Todos" : ({ building: "Edificios", container: "Contenedores", device: "Dispositivos", connection: "Conexiones" })[f]}
            </Text>
          </TouchableOpacity>
        ))}
      </View>

      <ScrollView style={{ flex: 1 }} showsVerticalScrollIndicator={false}>
        <SectionTitle count={filteredBuildings.length}>Edificios</SectionTitle>
        {filteredBuildings.map((b) => (
          <Row key={b.id} icon="building" title={b.name} subtitle="Edificio" onPress={() => onSelect("building", b.id)} />
        ))}

        <SectionTitle count={filteredContainers.length}>Contenedores</SectionTitle>
        {filteredContainers.map((c) => {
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

        <SectionTitle count={filteredDevices.length}>Dispositivos</SectionTitle>
        {filteredDevices.map((d) => (
          <Row
            key={d.id}
            icon={deviceIcon(d.modelId)}
            title={deviceLabel(d.id)}
            subtitle={deviceParent(d)}
            onPress={() => onSelect("device", d.id)}
          />
        ))}

        <SectionTitle count={filteredConnections.length}>Conexiones</SectionTitle>
        {filteredConnections.map((c) => (
          <Row
            key={c.id}
            icon="cable"
            title={c.name || `${deviceLabel(c.sourceDeviceId)} ➜ ${deviceLabel(c.targetDeviceId)}`}
            subtitle={
              [c.sourcePort, c.targetPort].filter(Boolean).length > 0
                ? `${c.sourcePort || "—"} ➜ ${c.targetPort || "—"}`
                : "ver atributos"
            }
            onPress={() => onLocateConnection(c.id)}
          />
        ))}

        {filteredConnections.length === 0 && filteredDevices.length > 0 && (
          <Text style={styles.hint}>Toca "Conectar" en la barra superior para crear cables.</Text>
        )}
        {filteredBuildings.length === 0 && filteredContainers.length === 0 && filteredDevices.length === 0 && filteredConnections.length === 0 && (
          <Text style={styles.hint}>No hay elementos que coincidan con la búsqueda o el filtro.</Text>
        )}
      </ScrollView>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    position: "absolute",
    right: 0,
    top: 0,
    bottom: 0,
    width: 300,
    maxWidth: "100%",
    backgroundColor: "#fff",
    borderLeftWidth: 1,
    borderLeftColor: "#E5E7EB",
    shadowColor: "#000",
    shadowOpacity: 0.1,
    shadowRadius: 10,
    shadowOffset: { width: -4, height: 0 },
    elevation: 10,
    zIndex: 3,
    // Panel anclado SOLO al área del lienzo (el padre relativo empieza bajo la topBar),
    // por lo que ya no tapa los botones Operativo/Conectar/Mover.
  },
  panelBar: {
    flexDirection: "row",
    alignItems: "center",
    justifyContent: "space-between",
    paddingHorizontal: 16,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    backgroundColor: "#F9FAFB",
  },
  panelTitle: { fontSize: 14, fontWeight: "800", color: "#111827" },
  closeBtn: { width: 28, height: 28, borderRadius: 14, backgroundColor: "#EEF2FF", alignItems: "center", justifyContent: "center" },
  searchContainer: {
    flexDirection: "row",
    alignItems: "center",
    backgroundColor: "#F3F4F6",
    margin: 12,
    borderRadius: 8,
    paddingHorizontal: 10,
    height: 36,
  },
  searchIcon: { marginRight: 8 },
  searchInput: { flex: 1, fontSize: 13, color: "#111827" },
  filterContainer: {
    flexDirection: "row",
    flexWrap: "wrap",
    gap: 6,
    paddingHorizontal: 12,
    marginBottom: 12,
    justifyContent: "center",
  },
  filterBtn: {
    paddingHorizontal: 8,
    paddingVertical: 4,
    borderRadius: 6,
    backgroundColor: "#F3F4F6",
    borderWidth: 1,
    borderColor: "#E5E7EB",
  },
  filterBtnActive: {
    backgroundColor: "#EEF2FF",
    borderColor: "#4338CA",
  },
  filterBtnText: { fontSize: 10, color: "#6B7280", fontWeight: "600" },
  filterBtnTextActive: { color: "#4338CA" },
  sectionTitle: { fontSize: 11, fontWeight: "800", color: "#6B7280", textTransform: "uppercase", marginTop: 16, marginBottom: 6, paddingHorizontal: 16 },
  count: { color: "#9CA3AF", fontWeight: "600" },
  row: { flexDirection: "row", alignItems: "center", paddingVertical: 10, paddingHorizontal: 16, gap: 10 },
  rowTitle: { fontSize: 13, fontWeight: "600", color: "#111827" },
  rowSub: { fontSize: 11, color: "#64748B", marginTop: 1 },
  hint: { fontSize: 11, color: "#9CA3AF", fontStyle: "italic", paddingHorizontal: 16, paddingVertical: 12, lineHeight: 16 },
});
