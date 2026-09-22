import React, { useState } from "react";
import { View, Text, StyleSheet, FlatList, TouchableOpacity } from "react-native";
import LabeledInput from "../components/LabeledInput";
import FormModal from "../components/FormModal";
import ConfirmDialog from "../components/ConfirmDialog";
import { useDataStore } from "../store/dataStore";
import { useCatalogStore } from "../store/catalogStore";
import { DeviceModel, ID } from "../types";
import { TopologyIcon } from "../components/TopologyIcon";

const COMMON_ICONS = ["cable", "network", "radio", "battery", "router", "wifi", "wrench", "tower", "server", "database", "satellite", "shield"];

function EditModelModal({ visible, model, onClose }: { visible: boolean; model?: DeviceModel; onClose: () => void }) {
  const updateDeviceModel = useDataStore((s) => s.updateDeviceModel);
  const deleteDeviceModel = useDataStore((s) => s.deleteDeviceModel);
  const devices = useDataStore((s) => s.devices);
  const [brand, setBrand] = useState(model?.brand ?? "");
  const [modelName, setModelName] = useState(model?.model ?? "");
  const [ports, setPorts] = useState(model?.factorySpecs?.ports ?? "");
  const [voltage, setVoltage] = useState(model?.factorySpecs?.voltage ?? "");
  const [manualUrl, setManualUrl] = useState(model?.manualUrl ?? "");
  const [icon, setIcon] = useState(model?.icon ?? "cable");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  React.useEffect(() => {
    if (visible && model) {
      setBrand(model.brand ?? "");
      setModelName(model.model ?? "");
      setPorts(model.factorySpecs?.ports ?? "");
      setVoltage(model.factorySpecs?.voltage ?? "");
      setManualUrl(model.manualUrl ?? "");
      setIcon(model.icon ?? "cable");
      setConfirmingDelete(false);
    }
  }, [visible, model?.id]);

  if (!model) return null;
  const inUse = Object.values(devices).some((device) => device.modelId === model.id);

  const save = () => {
    updateDeviceModel(model.id, {
      brand: brand.trim() || undefined,
      model: modelName.trim() || undefined,
      factorySpecs: { ...model.factorySpecs, ports: ports.trim() || undefined, voltage: voltage.trim() || undefined },
      manualUrl: manualUrl.trim() || undefined,
      icon,
    });
    onClose();
  };

  return (
    <>
      <FormModal visible={visible} title={model.name} onClose={onClose} onSave={save} onDelete={() => setConfirmingDelete(true)}>
      <Text style={styles.label}>Icono</Text>
      <View style={styles.iconRow}>
        {COMMON_ICONS.map((ic) => (
          <TouchableOpacity key={ic} onPress={() => setIcon(ic)} style={[styles.iconOption, icon === ic && styles.iconOptionSelected]}>
            <TopologyIcon name={ic} size={22} />
          </TouchableOpacity>
        ))}
      </View>
      <LabeledInput label="Marca" value={brand} onChangeText={setBrand} />
      <LabeledInput label="Modelo" value={modelName} onChangeText={setModelName} />
      <LabeledInput label="Puertos" value={ports} onChangeText={setPorts} />
      <LabeledInput label="Voltaje de alimentación" value={voltage} onChangeText={setVoltage} />
      <LabeledInput label="URL del manual (PDF)" value={manualUrl} onChangeText={setManualUrl} placeholder="https://.../manual.pdf" autoCapitalize="none" />
      </FormModal>

      <ConfirmDialog
        visible={confirmingDelete}
        title="Eliminar del catálogo"
        message={inUse
          ? `El modelo "${model.name}" tiene dispositivos asociados. Cámbialos de modelo o elimínalos antes.`
          : `¿Eliminar "${model.name}" del catálogo?`}
        onClose={() => setConfirmingDelete(false)}
        buttons={[
          { label: "Cancelar", style: "cancel", onPress: () => {} },
          ...(inUse ? [] : [{ label: "Eliminar", style: "destructive" as const, onPress: () => { deleteDeviceModel(model.id); onClose(); } }]),
        ]}
      />
    </>
  );
}

export default function CatalogScreen() {
  const deviceModels = useDataStore((s) => s.deviceModels);
  const classifications = useCatalogStore((s) => s.classifications);
  const getDeviceTypes = useCatalogStore((s) => s.getDeviceTypes);
  const setClassificationIcon = useCatalogStore((s) => s.setClassificationIcon);

  const [editing, setEditing] = useState<ID | undefined>(undefined);
  const models = Object.values(deviceModels);

  return (
    <View style={{ flex: 1, backgroundColor: "#F9FAFB" }}>
      <View style={styles.header}>
        <Text style={styles.headerTitle}>Catálogo</Text>
        <Text style={styles.headerSub}>Modelos de dispositivos y clasificaciones</Text>
      </View>

      <FlatList
        data={models}
        keyExtractor={(m) => m.id}
        contentContainerStyle={{ padding: 16 }}
        ListEmptyComponent={<Text style={styles.empty}>Aún no hay dispositivos creados.</Text>}
        ListHeaderComponent={
          <View style={{ marginBottom: 16 }}>
            <Text style={styles.section}>Clasificaciones</Text>
            <View style={styles.classRow}>
              {classifications.map((c) => (
                <View key={c.id} style={styles.classChip}>
                  <TopologyIcon name={c.icon} size={16} />
                  <Text style={styles.classText}>{c.label}</Text>
                  <Text style={styles.classCount}>{getDeviceTypes(c.id).length} tipos</Text>
                </View>
              ))}
            </View>
            <Text style={[styles.section, { marginTop: 16 }]}>Dispositivos</Text>
          </View>
        }
        renderItem={({ item }) => {
          const cls = classifications.find((c) => c.id === item.classificationId);
          const type = getDeviceTypes(item.classificationId).find((t) => t.id === item.typeId);
          return (
            <TouchableOpacity style={styles.row} onPress={() => setEditing(item.id)}>
              <View style={{ marginRight: 12 }}><TopologyIcon name={item.icon ?? type?.icon ?? "cable"} size={26} /></View>
              <View style={{ flex: 1 }}>
                <Text style={styles.rowTitle}>{item.name}</Text>
                <Text style={styles.rowSub}>
                  {cls?.label} · {type?.label} {item.brand ? `· ${item.brand}` : ""} {item.model ? `· ${item.model}` : ""}
                </Text>
              </View>
              <Text style={{ color: "#9CA3AF" }}>›</Text>
            </TouchableOpacity>
          );
        }}
      />

      <EditModelModal visible={!!editing} model={editing ? deviceModels[editing] : undefined} onClose={() => setEditing(undefined)} />
    </View>
  );
}

const styles = StyleSheet.create({
  header: { paddingTop: 54, paddingBottom: 12, paddingHorizontal: 16, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  headerTitle: { fontSize: 20, fontWeight: "800", color: "#111827" },
  headerSub: { fontSize: 12, color: "#9CA3AF", marginTop: 2 },
  section: { fontSize: 13, fontWeight: "700", color: "#6B7280", textTransform: "uppercase", marginBottom: 8 },
  classRow: { flexDirection: "row", flexWrap: "wrap", gap: 8 },
  classChip: { backgroundColor: "#fff", borderRadius: 10, paddingVertical: 8, paddingHorizontal: 10, borderWidth: 1, borderColor: "#E5E7EB", alignItems: "center", minWidth: 90 },
  classText: { fontSize: 12, fontWeight: "700", color: "#111827", marginTop: 2 },
  classCount: { fontSize: 10, color: "#9CA3AF" },
  row: { flexDirection: "row", alignItems: "center", backgroundColor: "#fff", borderRadius: 10, padding: 12, marginBottom: 8, borderWidth: 1, borderColor: "#E5E7EB" },
  rowIcon: { fontSize: 26, marginRight: 12 },
  rowTitle: { fontSize: 15, fontWeight: "700", color: "#111827" },
  rowSub: { fontSize: 12, color: "#6B7280", marginTop: 2 },
  empty: { textAlign: "center", color: "#9CA3AF", marginTop: 40 },
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 6 },
  iconRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 16 },
  iconOption: { width: 44, height: 44, borderRadius: 8, borderWidth: 1, borderColor: "#D1D5DB", alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
  iconOptionSelected: { borderColor: "#2563EB", borderWidth: 2, backgroundColor: "#EFF6FF" },
});
