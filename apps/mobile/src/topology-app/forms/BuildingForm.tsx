import React, { useEffect, useState } from "react";
import { View, Text, StyleSheet } from "react-native";
import FormModal from "../components/FormModal";
import LabeledInput from "../components/LabeledInput";
import PhotoPicker from "../components/PhotoPicker";
import ConfirmDialog from "../components/ConfirmDialog";
import { useDataStore } from "../store/dataStore";
import { Building, ID } from "../types";

interface Props {
  visible: boolean;
  onClose: () => void;
  buildingId?: ID; // si viene, es edición
  createAt?: { x: number; y: number };
}

export default function BuildingForm({ visible, onClose, buildingId, createAt }: Props) {
  const building = useDataStore((s) => (buildingId ? s.buildings[buildingId] : undefined));
  const containersAll = useDataStore((s) => s.containers);
  const devicesAll = useDataStore((s) => s.devices);
  const addBuilding = useDataStore((s) => s.addBuilding);
  const updateBuilding = useDataStore((s) => s.updateBuilding);
  const deleteBuilding = useDataStore((s) => s.deleteBuilding);

  const [name, setName] = useState("");
  const [location, setLocation] = useState("");
  const [address, setAddress] = useState("");
  const [indications, setIndications] = useState("");
  const [photo, setPhoto] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  useEffect(() => {
    if (visible) {
      setName(building?.name ?? "");
      setLocation(building?.location ?? "");
      setAddress(building?.address ?? "");
      setIndications(building?.indications ?? "");
      setPhoto(building?.photo);
      setError(undefined);
      setConfirmingDelete(false);
    }
  }, [visible, buildingId]);

  const childInfo = (() => {
    if (!buildingId) return null;
    const nContainers = Object.values(containersAll).filter((c) => c.buildingId === buildingId).length;
    const nDevices = Object.values(devicesAll).filter((d) => d.buildingId === buildingId && !d.containerId).length;
    if (nContainers === 0 && nDevices === 0) return null;
    return `${nContainers} contenedor(es) y ${nDevices} dispositivo(s) en su interior.`;
  })();

  const save = () => {
    if (!name.trim()) {
      setError("El edificio necesita un nombre para guardarse.");
      return;
    }
    const data: Omit<Building, "id"> = {
      name: name.trim(),
      location: location.trim() || undefined,
      address: address.trim() || undefined,
      indications: indications.trim() || undefined,
      photo,
      x: building?.x ?? createAt?.x ?? 40,
      y: building?.y ?? createAt?.y ?? 40,
    };
    if (buildingId) updateBuilding(buildingId, data);
    else addBuilding(data);
    onClose();
  };

  const remove = () => {
    if (!buildingId) return;
    deleteBuilding(buildingId, "release");
    onClose();
  };

  const removeAll = () => {
    if (!buildingId) return;
    deleteBuilding(buildingId, "all");
    onClose();
  };

  return (
    <>
      <FormModal visible={visible} title={buildingId ? "Editar edificio" : "Nuevo edificio"} onClose={onClose} onSave={save} onDelete={buildingId ? () => setConfirmingDelete(true) : undefined}>
        <LabeledInput label="Nombre" value={name} onChangeText={(t) => { setName(t); if (error) setError(undefined); }} placeholder="Ej. Edificio Central" />
        {!!error && <Text style={styles.error}>{error}</Text>}
        <LabeledInput label="Ubicación (lat, long)" value={location} onChangeText={setLocation} placeholder="19.4012, -99.2900" />
        <LabeledInput label="Dirección" value={address} onChangeText={setAddress} placeholder="Av. Constituyentes 900…" />
        <LabeledInput label="Indicaciones" value={indications} onChangeText={setIndications} placeholder="Cómo llegar, accesos, etc." multiline numberOfLines={3} />
        <PhotoPicker
          label="Foto"
          photos={photo ? [{ id: "p", uri: photo }] : []}
          multiple={false}
          onChange={(ps) => setPhoto(ps[0]?.uri)}
        />
      </FormModal>

      <ConfirmDialog
        visible={confirmingDelete}
        title="Eliminar edificio"
        message={`¿Qué deseas hacer con los elementos que contiene?${childInfo ? `\n\n${childInfo}` : ""}`}
        onClose={() => setConfirmingDelete(false)}
        buttons={[
          { label: "Cancelar", style: "cancel", onPress: () => {} },
          { label: "Solo el edificio (los elementos quedan sueltos en el lienzo)", onPress: remove },
          { label: "Borrar todo, incluidos los elementos", style: "destructive", onPress: removeAll },
        ]}
      />
    </>
  );
}

const styles = StyleSheet.create({
  error: { color: "#DC2626", fontSize: 13, fontWeight: "600", marginTop: -8, marginBottom: 10 },
});
