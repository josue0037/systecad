import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import FormModal from "../components/FormModal";
import LabeledInput from "../components/LabeledInput";
import PhotoPicker from "../components/PhotoPicker";
import CatalogPicker from "../components/CatalogPicker";
import SimplePicker from "../components/SimplePicker";
import ConfirmDialog from "../components/ConfirmDialog";
import { useDataStore } from "../store/dataStore";
import { useCatalogStore } from "../store/catalogStore";
import { Container, ID } from "../types";

interface Props {
  visible: boolean;
  onClose: () => void;
  containerId?: ID;
  createAt?: { x: number; y: number; buildingId?: ID };
}

export default function ContainerForm({ visible, onClose, containerId, createAt }: Props) {
  const container = useDataStore((s) => (containerId ? s.containers[containerId] : undefined));
  const buildingsRecord = useDataStore((s) => s.buildings);
  const buildings = Object.values(buildingsRecord);
  const devicesAll = useDataStore((s) => s.devices);
  const addContainer = useDataStore((s) => s.addContainer);
  const updateContainer = useDataStore((s) => s.updateContainer);
  const deleteContainer = useDataStore((s) => s.deleteContainer);

  const containerTypes = useCatalogStore((s) => s.containerTypes);
  const addContainerType = useCatalogStore((s) => s.addContainerType);

  const [name, setName] = useState("");
  const [inventoryNumber, setInventoryNumber] = useState("");
  const [typeId, setTypeId] = useState<string>("ct_torre");
  const [observations, setObservations] = useState("");
  const [photos, setPhotos] = useState<{ id: string; uri: string }[]>([]);
  const [buildingId, setBuildingId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (visible) {
      setName(container?.name ?? "");
      setInventoryNumber(container?.inventoryNumber ?? "");
      setTypeId(container?.typeId ?? "ct_torre");
      setObservations(container?.observations ?? "");
      setPhotos(container?.photos ?? []);
      setBuildingId(container?.buildingId ?? createAt?.buildingId);
      setError(undefined);
      setConfirmingDelete(false);
    }
  }, [visible, containerId]);

  const childInfo = (() => {
    if (!containerId) return null;
    const nDevices = Object.values(devicesAll).filter((d) => d.containerId === containerId).length;
    return nDevices > 0 ? `${nDevices} dispositivo(s) en su interior.` : null;
  })();

  const save = () => {
    if (!name.trim()) {
      setError("El contenedor necesita un nombre para guardarse.");
      return;
    }
    const data: Omit<Container, "id" | "photos"> = {
      name: name.trim(),
      inventoryNumber: inventoryNumber.trim() || undefined,
      typeId,
      observations: observations.trim() || undefined,
      buildingId,
      x: container?.x ?? createAt?.x ?? 40,
      y: container?.y ?? createAt?.y ?? 40,
    };
    if (containerId) {
      updateContainer(containerId, { ...data, photos });
    } else {
      const created = addContainer(data);
      updateContainer(created.id, { photos });
    }
    onClose();
  };

  const remove = () => {
    if (!containerId) return;
    deleteContainer(containerId, "release");
    onClose();
  };

  const removeAll = () => {
    if (!containerId) return;
    deleteContainer(containerId, "all");
    onClose();
  };

  return (
    <>
      <FormModal visible={visible} title={containerId ? "Editar contenedor" : "Nuevo contenedor"} onClose={onClose} onSave={save} onDelete={containerId ? () => setConfirmingDelete(true) : undefined}>
        <LabeledInput label="Nombre" value={name} onChangeText={(t) => { setName(t); if (error) setError(undefined); }} placeholder="Ej. Rack Principal" />
        {!!error && <Text style={styles.error}>{error}</Text>}
        <LabeledInput label="Número de inventario (opcional)" value={inventoryNumber} onChangeText={setInventoryNumber} />
        <SimplePicker
          label="Edificio"
          options={buildings.map((b) => ({ id: b.id, label: b.name, icon: "building" }))}
          value={buildingId}
          onChange={setBuildingId}
        />
        <CatalogPicker
          label="Tipo"
          options={containerTypes}
          value={typeId}
          onChange={setTypeId}
          onCreateOther={(label) => addContainerType(label).id}
        />
        <LabeledInput label="Observaciones" value={observations} onChangeText={setObservations} multiline numberOfLines={3} />
        <PhotoPicker photos={photos} onChange={setPhotos} />
      </FormModal>

      <ConfirmDialog
        visible={confirmingDelete}
        title="Eliminar contenedor"
        message={`¿Qué deseas hacer con los dispositivos que contiene?${childInfo ? `\n\n${childInfo}` : ""}`}
        onClose={() => setConfirmingDelete(false)}
        buttons={[
          { label: "Cancelar", style: "cancel", onPress: () => {} },
          { label: "Solo el contenedor (los dispositivos quedan sueltos en el lienzo)", onPress: remove },
          { label: "Borrar todo, incluidos los dispositivos", style: "destructive", onPress: removeAll },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  error: { color: "#DC2626", fontSize: 13, fontWeight: "600", marginTop: -8, marginBottom: 10 },
});
