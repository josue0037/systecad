import React, { useEffect, useMemo, useState } from "react";
import { View, Text, TouchableOpacity, StyleSheet, FlatList, TextInput } from "react-native";
import FormModal from "../components/FormModal";
import LabeledInput from "../components/LabeledInput";
import PhotoPicker from "../components/PhotoPicker";
import CatalogPicker from "../components/CatalogPicker";
import SimplePicker from "../components/SimplePicker";
import ConfirmDialog from "../components/ConfirmDialog";
import { useDataStore } from "../store/dataStore";
import { useCatalogStore } from "../store/catalogStore";
import { DeviceConfigField, DeviceInstance, DeviceModel, DevicePort, DeviceStatus, ID } from "../types";
import { genId } from "../utils/id";
import { TopologyIcon } from "../components/TopologyIcon";
import { Plus } from "lucide-react-native";

interface Props {
  visible: boolean;
  onClose: () => void;
  deviceId?: ID;
  createAt?: { x: number; y: number; buildingId?: ID; containerId?: ID };
}

const STATUS_OPTIONS: { id: DeviceStatus; label: string; color: string }[] = [
  { id: "operativo", label: "Operativo", color: "#16A34A" },
  { id: "mantenimiento", label: "En mantenimiento", color: "#D97706" },
  { id: "falla", label: "Falla", color: "#DC2626" },
  { id: "retirado", label: "Retirado", color: "#6B7280" },
];

export default function DeviceForm({ visible, onClose, deviceId, createAt }: Props) {
  const device = useDataStore((s) => (deviceId ? s.devices[deviceId] : undefined));
  const deviceModels = useDataStore((s) => s.deviceModels);
  const buildings = useDataStore((s) => Object.values(s.buildings));
  const allContainers = useDataStore((s) => Object.values(s.containers));
  const addDevice = useDataStore((s) => s.addDevice);
  const updateDevice = useDataStore((s) => s.updateDevice);
  const deleteDevice = useDataStore((s) => s.deleteDevice);
  const addDeviceModel = useDataStore((s) => s.addDeviceModel);

  const classifications = useCatalogStore((s) => s.classifications);
  const getDeviceTypes = useCatalogStore((s) => s.getDeviceTypes);
  const addClassification = useCatalogStore((s) => s.addClassification);
  const addDeviceType = useCatalogStore((s) => s.addDeviceType);
  const configFieldKeys = useCatalogStore((s) => s.configFieldKeys);
  const addConfigFieldKey = useCatalogStore((s) => s.addConfigFieldKey);
  const portTypes = useCatalogStore((s) => s.portTypes);
  const addPortType = useCatalogStore((s) => s.addPortType);

  // --- selección / creación de modelo (atributos compartidos) ---
  const [modelId, setModelId] = useState<string | undefined>(undefined);
  const [creatingModel, setCreatingModel] = useState(false);
  const [mName, setMName] = useState("");
  const [mClassification, setMClassification] = useState("cls_energia");
  const [mType, setMType] = useState("");
  const [mBrand, setMBrand] = useState("");
  const [mModel, setMModel] = useState("");
  const [mPorts, setMPorts] = useState("");
  const [mVoltage, setMVoltage] = useState("");

  // --- atributos de instancia ---
  const [serialNumber, setSerialNumber] = useState("");
  const [locationNote, setLocationNote] = useState("");
  const [observations, setObservations] = useState("");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<{ id: string; uri: string }[]>([]);
  const [status, setStatus] = useState<DeviceStatus>("operativo");
  const [config, setConfig] = useState<DeviceConfigField[]>([]);
  const [ports, setPorts] = useState<DevicePort[]>([]);

  // --- ubicación (dónde vive este dispositivo en la jerarquía) ---
  const [buildingId, setBuildingId] = useState<string | undefined>(undefined);
  const [containerId, setContainerId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const modelOptions = useMemo(() => Object.values(deviceModels), [deviceModels]);
  const typeOptions = getDeviceTypes(mClassification).map((t) => ({ id: t.id, label: t.label, icon: t.icon }));

  useEffect(() => {
    if (!visible) return;
    if (device) {
      setModelId(device.modelId);
      setCreatingModel(false);
      setSerialNumber(device.serialNumber ?? "");
      setLocationNote(device.locationNote ?? "");
      setObservations(device.observations ?? "");
      setNotes(device.notes ?? "");
      setPhotos(device.photos ?? []);
      setStatus(device.status);
      setConfig(device.config ?? []);
      setPorts(device.ports ?? []);
      const dContainer = device.containerId ? allContainers.find((c) => c.id === device.containerId) : undefined;
      setContainerId(device.containerId);
      setBuildingId(device.buildingId ?? dContainer?.buildingId);
      setError(undefined);
      setConfirmingDelete(false);
    } else {
      setModelId(modelOptions[0]?.id);
      setCreatingModel(modelOptions.length === 0);
      setSerialNumber("");
      setLocationNote("");
      setObservations("");
      setNotes("");
      setPhotos([]);
      setStatus("operativo");
      setConfig([]);
      setPorts([]);
      setContainerId(createAt?.containerId);
      setBuildingId(createAt?.buildingId ?? (createAt?.containerId ? allContainers.find((c) => c.id === createAt.containerId)?.buildingId : undefined));
      setMName("");
      setMClassification("cls_energia");
      setMType("");
      setMBrand("");
      setMModel("");
      setMPorts("");
      setMVoltage("");
      setError(undefined);
      setConfirmingDelete(false);
    }
  }, [visible, deviceId]);

  const resolveModelId = (): string | undefined => {
    if (!creatingModel) return modelId;
    if (!mName.trim() || !mType) {
      setError("Nombre y tipo son obligatorios para crear el modelo del dispositivo.");
      return undefined;
    }
    const model: Omit<DeviceModel, "id"> = {
      name: mName.trim(),
      classificationId: mClassification,
      typeId: mType,
      brand: mBrand.trim() || undefined,
      model: mModel.trim() || undefined,
      factorySpecs: { ports: mPorts.trim() || undefined, voltage: mVoltage.trim() || undefined },
    };
    return addDeviceModel(model).id;
  };

  const save = () => {
    const finalModelId = resolveModelId();
    if (!finalModelId) return;
    const data: Omit<DeviceInstance, "id" | "photos" | "config"> = {
      modelId: finalModelId,
      serialNumber: serialNumber.trim() || undefined,
      locationNote: locationNote.trim() || undefined,
      observations: observations.trim() || undefined,
      notes: notes.trim() || undefined,
      status,
      containerId,
      buildingId: containerId ? undefined : buildingId, // si tiene contenedor, el edificio se deduce del contenedor
      x: device?.x ?? createAt?.x ?? 40,
      y: device?.y ?? createAt?.y ?? 40,
    };
    if (deviceId) {
      updateDevice(deviceId, { ...data, photos, config, ports });
    } else {
      const created = addDevice(data);
      updateDevice(created.id, { photos, config, ports });
    }
    onClose();
  };

  const remove = () => {
    if (!deviceId) return;
    deleteDevice(deviceId);
    onClose();
  };

  const addConfigRow = () => setConfig((c) => [...c, { key: configFieldKeys[0]?.label ?? "Campo", value: "" }]);
  const updateConfigRow = (idx: number, patch: Partial<DeviceConfigField>) =>
    setConfig((c) => c.map((row, i) => (i === idx ? { ...row, ...patch } : row)));
  const removeConfigRow = (idx: number) => setConfig((c) => c.filter((_, i) => i !== idx));

  const addPort = () =>
    setPorts((p) => [...p, { id: genId("port"), name: "", typeId: portTypes[0]?.id ?? "" }]);
  const updatePort = (idx: number, patch: Partial<DevicePort>) =>
    setPorts((p) => p.map((port, i) => (i === idx ? { ...port, ...patch } : port)));
  const removePort = (idx: number) => setPorts((p) => p.filter((_, i) => i !== idx));

  return (
    <>
      <FormModal visible={visible} title={deviceId ? "Editar dispositivo" : "Nuevo dispositivo"} onClose={onClose} onSave={save} onDelete={deviceId ? () => setConfirmingDelete(true) : undefined}>
        {!!error && <Text style={styles.formError}>{error}</Text>}
        {/* ---------- Modelo (atributos compartidos) ---------- */}
      <Text style={styles.section}>Modelo de dispositivo</Text>
      {modelOptions.length > 0 && !creatingModel && (
        <>
          <FlatList
            data={modelOptions}
            horizontal
            keyExtractor={(m) => m.id}
            showsHorizontalScrollIndicator={false}
            renderItem={({ item }) => (
              <TouchableOpacity
                style={[styles.modelChip, item.id === modelId && styles.modelChipSelected]}
                onPress={() => setModelId(item.id)}
              >
                <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                  <TopologyIcon name={item.icon ?? "cable"} size={16} color={item.id === modelId ? "#fff" : "#334155"} />
                  <Text style={item.id === modelId ? styles.modelChipTextSelected : styles.modelChipText}>{item.name}</Text>
                </View>
              </TouchableOpacity>
            )}
          />
          <TouchableOpacity onPress={() => setCreatingModel(true)} style={{ marginTop: 8, marginBottom: 14 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Plus size={16} color="#2563EB" /><Text style={styles.link}>Crear nuevo modelo</Text></View>
          </TouchableOpacity>
        </>
      )}

      {creatingModel && (
        <View style={styles.card}>
          {modelOptions.length > 0 && (
            <TouchableOpacity onPress={() => setCreatingModel(false)} style={{ marginBottom: 10 }}>
              <Text style={styles.link}>← Usar un modelo existente</Text>
            </TouchableOpacity>
          )}
          <LabeledInput label="Nombre del modelo" value={mName} onChangeText={(t) => { setMName(t); if (error) setError(undefined); }} placeholder="Ej. UPS APC Smart 1500" />
          <CatalogPicker
            label="Clasificación"
            options={classifications}
            value={mClassification}
            onChange={(id) => {
              setMClassification(id);
              setMType("");
              if (error) setError(undefined);
            }}
            onCreateOther={(label) => addClassification(label).id}
          />
          <CatalogPicker
            label="Tipo"
            options={typeOptions}
            value={mType}
            onChange={(id) => {
              setMType(id);
              if (error) setError(undefined);
            }}
            onCreateOther={(label) => addDeviceType(mClassification, label).id}
          />
          <LabeledInput label="Marca" value={mBrand} onChangeText={setMBrand} />
          <LabeledInput label="Modelo" value={mModel} onChangeText={setMModel} />
          <LabeledInput label="Puertos (características de fábrica)" value={mPorts} onChangeText={setMPorts} placeholder="Ej. 8x RJ45 Gigabit" />
          <LabeledInput label="Voltaje de alimentación" value={mVoltage} onChangeText={setMVoltage} placeholder="Ej. 100-240V AC" />
          <Text style={styles.hint}>Marca, modelo, icono y manual también se pueden editar luego desde el Catálogo.</Text>
        </View>
      )}

      {/* ---------- Instancia ---------- */}
      <Text style={styles.section}>Datos de esta instancia</Text>
      <LabeledInput label="Número de serie" value={serialNumber} onChangeText={setSerialNumber} />

      <SimplePicker
        label="Edificio"
        options={buildings.map((b) => ({ id: b.id, label: b.name, icon: "building" }))}
        value={buildingId}
        onChange={(id) => {
          setBuildingId(id);
          // si el contenedor elegido no pertenece a este edificio, se limpia
          const c = allContainers.find((c) => c.id === containerId);
          if (c && c.buildingId !== id) setContainerId(undefined);
        }}
      />
      <SimplePicker
        label="Contenedor"
        options={allContainers
          .filter((c) => (buildingId ? c.buildingId === buildingId : !c.buildingId))
          .map((c) => ({ id: c.id, label: c.name, icon: "server" }))}
        value={containerId}
        onChange={setContainerId}
        noneLabel={buildingId ? "Ninguno (directo en el edificio)" : "Ninguno (suelto en el lienzo)"}
      />

      <LabeledInput label="Ubicación / nota" value={locationNote} onChangeText={setLocationNote} placeholder="Ej. Rack 2, unidad 5" />

      <Text style={styles.label}>Estado</Text>
      <View style={styles.statusRow}>
        {STATUS_OPTIONS.map((opt) => (
          <TouchableOpacity
            key={opt.id}
            style={[styles.statusChip, { borderColor: opt.color }, status === opt.id && { backgroundColor: opt.color }]}
            onPress={() => setStatus(opt.id)}
          >
            <Text style={{ color: status === opt.id ? "#fff" : opt.color, fontWeight: "600", fontSize: 12 }}>{opt.label}</Text>
          </TouchableOpacity>
        ))}
      </View>

      <LabeledInput label="Observaciones" value={observations} onChangeText={setObservations} multiline numberOfLines={3} />
      <LabeledInput label="Notas" value={notes} onChangeText={setNotes} multiline numberOfLines={2} />
      <PhotoPicker photos={photos} onChange={setPhotos} />

      {/* ---------- Configuración ---------- */}
      <Text style={styles.section}>Configuración</Text>
      {config.map((row, idx) => (
        <View key={idx} style={styles.configRow}>
          <View style={{ flex: 1, marginRight: 8 }}>
            <CatalogPicker
              label={idx === 0 ? "Campo" : ""}
              options={configFieldKeys}
              value={configFieldKeys.find((k) => k.label === row.key)?.id}
              onChange={(id) => {
                const entry = configFieldKeys.find((k) => k.id === id);
                updateConfigRow(idx, { key: entry?.label ?? row.key });
              }}
              onCreateOther={(label) => addConfigFieldKey(label).id}
            />
          </View>
          <View style={{ flex: 1, marginRight: 8 }}>
            <Text style={idx === 0 ? styles.label : { height: 0 }}>{idx === 0 ? "Valor" : ""}</Text>
            <TextInput
              style={styles.configInput}
              value={row.value}
              onChangeText={(v) => updateConfigRow(idx, { value: v })}
              placeholder="Valor"
            />
          </View>
          <TouchableOpacity onPress={() => removeConfigRow(idx)} style={styles.removeBtn}>
            <Text style={{ color: "#DC2626", fontSize: 18 }}>×</Text>
          </TouchableOpacity>
        </View>
      ))}
      <TouchableOpacity onPress={addConfigRow} style={{ marginTop: 4, marginBottom: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Plus size={16} color="#2563EB" /><Text style={styles.link}>Agregar campo de configuración</Text></View>
      </TouchableOpacity>

      {/* ---------- Puertos ---------- */}
      <Text style={styles.section}>Puertos</Text>
      {ports.length === 0 && (
        <Text style={styles.portEmpty}>Todavía no hay puertos. Agrégalos para describir a dónde se conectan los cables.</Text>
      )}
      {ports.map((pt, idx) => (
        <View key={pt.id} style={styles.portCard}>
          <View style={styles.portHeadRow}>
            <View style={{ flex: 1, marginRight: 8 }}>
              <Text style={styles.portNo}>{idx + 1}</Text>
            </View>
            <TouchableOpacity onPress={() => removePort(idx)} style={styles.removeBtn}>
              <Text style={{ color: "#DC2626", fontSize: 18 }}>×</Text>
            </TouchableOpacity>
          </View>
          <LabeledInput label="Nombre" value={pt.name} onChangeText={(t) => updatePort(idx, { name: t })} placeholder="Ej. conexion1" />
          <LabeledInput
            label="Número"
            value={pt.number ?? ""}
            onChangeText={(t) => updatePort(idx, { number: t })}
            placeholder="Ej. 1"
            keyboardType="numbers-and-punctuation"
          />
          <CatalogPicker
            label="Tipo"
            options={portTypes}
            value={pt.typeId}
            onChange={(id) => updatePort(idx, { typeId: id })}
            onCreateOther={(label) => addPortType(label).id}
          />
        </View>
      ))}
      <TouchableOpacity onPress={addPort} style={{ marginTop: 4, marginBottom: 20 }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Plus size={16} color="#2563EB" /><Text style={styles.link}>Agregar puerto</Text></View>
      </TouchableOpacity>
      </FormModal>

      <ConfirmDialog
        visible={confirmingDelete}
        title="Eliminar dispositivo"
        message="Esta acción no se puede deshacer. También se eliminarán sus conexiones."
        onClose={() => setConfirmingDelete(false)}
        buttons={[
          { label: "Cancelar", style: "cancel", onPress: () => {} },
          { label: "Eliminar dispositivo", style: "destructive", onPress: remove },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  formError: { color: "#DC2626", fontSize: 13, fontWeight: "600", marginBottom: 12 },
  section: { fontSize: 14, fontWeight: "700", color: "#111827", marginTop: 8, marginBottom: 10 },
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 4 },
  hint: { fontSize: 11, color: "#9CA3AF", marginTop: 4 },
  link: { color: "#2563EB", fontWeight: "600", fontSize: 14 },
  card: { backgroundColor: "#fff", borderRadius: 10, padding: 12, borderWidth: 1, borderColor: "#E5E7EB", marginBottom: 14 },
  modelChip: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 20,
    paddingHorizontal: 12,
    paddingVertical: 8,
    marginRight: 8,
    backgroundColor: "#fff",
  },
  modelChipSelected: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  modelChipText: { fontSize: 13, color: "#111827" },
  modelChipTextSelected: { fontSize: 13, color: "#fff", fontWeight: "700" },
  statusRow: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 14 },
  statusChip: { borderWidth: 1.5, borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  configRow: { flexDirection: "row", alignItems: "flex-end", marginBottom: 6 },
  configInput: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 8,
    paddingHorizontal: 10,
    paddingVertical: 9,
    fontSize: 14,
    backgroundColor: "#fff",
  },
  removeBtn: { paddingHorizontal: 8, paddingVertical: 9 },
  portEmpty: { fontSize: 12, color: "#9CA3AF", marginBottom: 12 },
  portCard: {
    backgroundColor: "#F9FAFB",
    borderWidth: 1,
    borderColor: "#E5E7EB",
    borderRadius: 10,
    padding: 12,
    marginBottom: 10,
  },
  portHeadRow: { flexDirection: "row", alignItems: "center", marginBottom: 4 },
  portNo: {
    fontSize: 12,
    fontWeight: "700",
    color: "#6B7280",
    backgroundColor: "#E5E7EB",
    alignSelf: "flex-start",
    borderRadius: 10,
    paddingHorizontal: 8,
    paddingVertical: 2,
  },
});
