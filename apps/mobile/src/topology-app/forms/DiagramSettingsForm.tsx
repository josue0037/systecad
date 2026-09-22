import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet, TouchableOpacity } from "react-native";
import FormModal from "../components/FormModal";
import LabeledInput from "../components/LabeledInput";
import { useDataStore } from "../store/dataStore";

interface Props {
  visible: boolean;
  onClose: () => void;
}

const STATUS_COLOR: Record<string, string> = {
  operativo: "#16A34A",
  mantenimiento: "#D97706",
  falla: "#DC2626",
};

export default function DiagramSettingsForm({ visible, onClose }: Props) {
  const diagram = useDataStore((s) => s.diagram);
  const updateDiagramMeta = useDataStore((s) => s.updateDiagramMeta);
  const recompute = useDataStore((s) => s.recomputeDiagramStatus);
  const devices = useDataStore((s) => s.devices);
  const deviceModels = useDataStore((s) => s.deviceModels);
  const connections = useDataStore((s) => s.connections);

  const [name, setName] = useState("");
  const [lat, setLat] = useState("");
  const [lng, setLng] = useState("");
  const [address, setAddress] = useState("");

  useEffect(() => {
    if (visible) {
      setName(diagram.name);
      setLat(diagram.lat ?? "");
      setLng(diagram.lng ?? "");
      setAddress(diagram.address ?? "");
    }
  }, [visible]);

  const save = () => {
    updateDiagramMeta({ name: name.trim() || diagram.name, lat, lng, address });
    onClose();
  };

  const connectionSummaries = Object.values(connections).map((c) => {
    const sModel = deviceModels[devices[c.sourceDeviceId]?.modelId ?? ""];
    const tModel = deviceModels[devices[c.targetDeviceId]?.modelId ?? ""];
    const sSerial = devices[c.sourceDeviceId]?.serialNumber;
    const tSerial = devices[c.targetDeviceId]?.serialNumber;
    return `${sModel?.name ?? "?"}${sSerial ? " · " + sSerial : ""}  ➜  ${tModel?.name ?? "?"}${tSerial ? " · " + tSerial : ""}`;
  });

  return (
    <FormModal visible={visible} title="Datos del diagrama" onClose={onClose} onSave={save}>
      <LabeledInput label="Nombre" value={name} onChangeText={setName} placeholder="Ej. Torre de la Puerta" />
      <LabeledInput label="Latitud" value={lat} onChangeText={setLat} keyboardType="numeric" />
      <LabeledInput label="Longitud" value={lng} onChangeText={setLng} keyboardType="numeric" />
      <LabeledInput label="Dirección" value={address} onChangeText={setAddress} placeholder="Av. Constituyentes 900, Cuajimalpa, CDMX" />

      <Text style={styles.label}>Estado operativo (automático)</Text>
      <View style={[styles.badge, { backgroundColor: STATUS_COLOR[diagram.operativeStatus] }]}>
        <Text style={styles.badgeText}>{diagram.operativeStatus.toUpperCase()}</Text>
      </View>
      <Text style={styles.hint}>
        Se calcula solo: si algún dispositivo del diagrama está en "falla", el diagrama entero pasa a "falla" automáticamente.
      </Text>
      <TouchableOpacity onPress={recompute} style={{ marginTop: 8, marginBottom: 20 }}>
        <Text style={styles.link}>↻ Recalcular ahora</Text>
      </TouchableOpacity>

      <Text style={styles.label}>Conexiones</Text>
      {connectionSummaries.length === 0 && <Text style={styles.hint}>Sin conexiones registradas todavía.</Text>}
      {connectionSummaries.map((s, i) => (
        <Text key={i} style={styles.connLine}>
          • {s}
        </Text>
      ))}
    </FormModal>
  );
}

const styles = StyleSheet.create({
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 6, marginTop: 6 },
  badge: { alignSelf: "flex-start", paddingHorizontal: 12, paddingVertical: 6, borderRadius: 14, marginBottom: 6 },
  badgeText: { color: "#fff", fontWeight: "700", fontSize: 12 },
  hint: { fontSize: 12, color: "#9CA3AF" },
  link: { color: "#2563EB", fontWeight: "600" },
  connLine: { fontSize: 13, color: "#374151", marginBottom: 4 },
});

