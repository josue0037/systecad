import React, { useEffect, useState } from "react";
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet, KeyboardAvoidingView, Platform } from "react-native";
import LabeledInput from "./LabeledInput";
import { useDataStore } from "../store/dataStore";
import { useCatalogStore } from "../store/catalogStore";
import { DevicePort, ID } from "../types";
import { genId } from "../utils/id";
import { Plus } from "lucide-react-native";

interface Props {
  visible: boolean;
  sourceDeviceId?: ID;
  targetDeviceId?: ID;
  onClose: () => void;
  onConfirm: (sourcePorts: DevicePort[], targetPorts: DevicePort[]) => void;
}

/** Burbuja que pide registrar al menos un puerto en cada dispositivo
 *  (dispositivo A a la izquierda, dispositivo B a la derecha) antes de
 *  poder trazar la conexión. */
export default function PortSetupBubble({ visible, sourceDeviceId, targetDeviceId, onClose, onConfirm }: Props) {
  const devices = useDataStore((s) => s.devices);
  const deviceModels = useDataStore((s) => s.deviceModels);
  const portTypes = useCatalogStore((s) => s.portTypes);

  const [aPorts, setAPorts] = useState<DevicePort[]>([]);
  const [bPorts, setBPorts] = useState<DevicePort[]>([]);
  const [error, setError] = useState<string | undefined>(undefined);

  useEffect(() => {
    if (!visible) return;
    setAPorts(sourceDeviceId ? devices[sourceDeviceId]?.ports ?? [] : []);
    setBPorts(targetDeviceId ? devices[targetDeviceId]?.ports ?? [] : []);
    setError(undefined);
  }, [visible, sourceDeviceId, targetDeviceId]);

  const deviceLabel = (id?: ID) => {
    const d = id ? devices[id] : undefined;
    const m = d ? deviceModels[d.modelId] : undefined;
    return m ? `${m.name}${d?.serialNumber ? " · " + d.serialNumber : ""}` : id ?? "";
  };

  const addRow = (ports: DevicePort[], setPorts: (p: DevicePort[]) => void) =>
    setPorts([...ports, { id: genId("port"), name: "", typeId: portTypes[0]?.id ?? "" }]);

  const patchRow = (ports: DevicePort[], setPorts: (p: DevicePort[]) => void, id: ID, patch: Partial<DevicePort>) =>
    setPorts(ports.map((p) => (p.id === id ? { ...p, ...patch } : p)));

  const removeRow = (ports: DevicePort[], setPorts: (p: DevicePort[]) => void, id: ID) =>
    setPorts(ports.filter((p) => p.id !== id));

  const renderColumn = (title: string, deviceId: ID | undefined, ports: DevicePort[], setPorts: (p: DevicePort[]) => void) => (
    <View style={styles.column}>
      <Text style={styles.colTitle}>{title}</Text>
      <Text style={styles.devLabel} numberOfLines={1}>{deviceLabel(deviceId)}</Text>
      {ports.length === 0 && <Text style={styles.empty}>Sin puertos registrados.</Text>}
      {ports.map((p, idx) => (
        <View key={p.id} style={styles.portCard}>
          <View style={styles.portHeadRow}>
            <Text style={styles.portNo}>{idx + 1}</Text>
            <TouchableOpacity onPress={() => removeRow(ports, setPorts, p.id)} style={styles.removeBtn}>
              <Text style={{ color: "#DC2626", fontSize: 18 }}>×</Text>
            </TouchableOpacity>
          </View>
          <LabeledInput label="Nombre" value={p.name} onChangeText={(t) => patchRow(ports, setPorts, p.id, { name: t })} placeholder="Ej. conexion1" />
          <LabeledInput
            label="Número"
            value={p.number ?? ""}
            onChangeText={(t) => patchRow(ports, setPorts, p.id, { number: t })}
            placeholder="Ej. 1"
            keyboardType="numbers-and-punctuation"
          />
          <Text style={styles.label}>Tipo</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginBottom: 6 }}>
            {portTypes.map((t) => {
              const selected = p.typeId === t.id;
              return (
                <TouchableOpacity
                  key={t.id}
                  style={[styles.typeChip, selected && styles.typeChipSelected]}
                  onPress={() => patchRow(ports, setPorts, p.id, { typeId: t.id })}
                >
                  <Text style={selected ? styles.typeChipTextSelected : styles.typeChipText}>{t.label}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        </View>
      ))}
      <TouchableOpacity onPress={() => addRow(ports, setPorts)} style={{ alignSelf: "flex-start" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Plus size={16} color="#2563EB" /><Text style={styles.link}>Agregar puerto</Text></View>
      </TouchableOpacity>
    </View>
  );

  const confirm = () => {
    if (!sourceDeviceId || !targetDeviceId) {
      onClose();
      return;
    }
    const clean = (ports: DevicePort[]) =>
      ports
        .map((p) => ({ ...p, name: p.name.trim(), number: p.number?.trim() || undefined }))
        .filter((p) => p.name.length > 0);
    const a = clean(aPorts);
    const b = clean(bPorts);
    if (a.length === 0 || b.length === 0) {
      setError("Cada dispositivo necesita al menos un puerto con nombre.");
      return;
    }
    setError(undefined);
    onConfirm(a, b);
  };

  return (
    <Modal visible={visible} transparent animationType="fade" onRequestClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === "ios" ? "padding" : undefined}>
        <View style={styles.overlay}>
          <View style={styles.bubble}>
            <Text style={styles.title}>Registrar puertos</Text>
            <Text style={styles.subtitle}>La conexión necesita un puerto en cada dispositivo. Regístralos aquí:</Text>
            {!!error && <Text style={styles.error}>{error}</Text>}
            <ScrollView style={{ maxHeight: 440 }} keyboardShouldPersistTaps="handled">
              <View style={styles.row}>
                {renderColumn("Dispositivo A · Origen", sourceDeviceId, aPorts, setAPorts)}
                {renderColumn("Dispositivo B · Destino", targetDeviceId, bPorts, setBPorts)}
              </View>
            </ScrollView>
            <View style={styles.actions}>
              <TouchableOpacity style={styles.cancelBtn} onPress={onClose}>
                <Text style={styles.cancelText}>Cancelar</Text>
              </TouchableOpacity>
              <TouchableOpacity style={styles.confirmBtn} onPress={confirm}>
                <Text style={styles.confirmText}>Registrar</Text>
              </TouchableOpacity>
            </View>
          </View>
        </View>
      </KeyboardAvoidingView>
    </Modal>
  );
}

const styles = StyleSheet.create({
  overlay: { flex: 1, backgroundColor: "rgba(0,0,0,0.45)", justifyContent: "center", padding: 16 },
  bubble: {
    backgroundColor: "#fff",
    borderRadius: 16,
    padding: 16,
    width: "100%",
    maxWidth: 760,
    alignSelf: "center",
  },
  title: { fontSize: 17, fontWeight: "800", color: "#111827" },
  subtitle: { fontSize: 13, color: "#4B5563", marginTop: 4, marginBottom: 14 },
  error: { fontSize: 13, color: "#DC2626", fontWeight: "600", marginBottom: 8 },
  row: { flexDirection: "row", gap: 12 },
  column: { flex: 1, backgroundColor: "#F9FAFB", borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB", padding: 10 },
  colTitle: { fontSize: 13, fontWeight: "700", color: "#111827" },
  devLabel: { fontSize: 12, color: "#6B7280", marginTop: 2, marginBottom: 8 },
  empty: { fontSize: 12, color: "#9CA3AF", marginBottom: 8 },
  portCard: {
    backgroundColor: "#fff",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 8,
    padding: 8,
    marginBottom: 8,
  },
  portHeadRow: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", marginBottom: 2 },
  portNo: {
    fontSize: 11,
    fontWeight: "700",
    color: "#6B7280",
    backgroundColor: "#E5E7EB",
    alignSelf: "flex-start",
    borderRadius: 9,
    paddingHorizontal: 7,
    paddingVertical: 1,
  },
  removeBtn: { paddingHorizontal: 6, paddingVertical: 2 },
  label: { fontSize: 12, fontWeight: "600", color: "#374151", marginBottom: 4 },
  typeChip: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 12,
    paddingHorizontal: 8,
    paddingVertical: 4,
    marginRight: 6,
    backgroundColor: "#fff",
  },
  typeChipSelected: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  typeChipText: { fontSize: 11, color: "#111827" },
  typeChipTextSelected: { fontSize: 11, color: "#fff", fontWeight: "700" },
  link: { color: "#2563EB", fontWeight: "600", fontSize: 13 },
  actions: { flexDirection: "row", justifyContent: "flex-end", gap: 10, marginTop: 14 },
  cancelBtn: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, paddingHorizontal: 16, paddingVertical: 10 },
  cancelText: { color: "#374151", fontWeight: "600", fontSize: 14 },
  confirmBtn: { backgroundColor: "#2563EB", borderRadius: 8, paddingHorizontal: 18, paddingVertical: 10 },
  confirmText: { color: "#fff", fontWeight: "700", fontSize: 14 },
});
