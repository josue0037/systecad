import React, { useEffect, useState } from "react";
import { Text, View, TouchableOpacity, StyleSheet } from "react-native";
import FormModal from "../components/FormModal";
import LabeledInput from "../components/LabeledInput";
import CatalogPicker from "../components/CatalogPicker";
import ConfirmDialog from "../components/ConfirmDialog";
import PortSetupBubble from "../components/PortSetupBubble";
import PhotoPicker from "../components/PhotoPicker";
import { useDataStore } from "../store/dataStore";
import { useCatalogStore } from "../store/catalogStore";
import { hallazgoOcupacion } from "../utils/ocupacion";
import { marcaDePuerto, mensajeBloqueo } from "../utils/estados";
import { idsDelCable } from "../utils/cablePar";
import { Connection, DevicePort, ID } from "../types";
import { Plus } from "lucide-react-native";
import { esBeta } from "../../beta/catalogo";
import SelectorColorCable from "../components/SelectorColorCable";
interface Props {
  visible: boolean;
  onClose: () => void;
  connectionId?: ID;
  // al crear, ya vienen fijos el origen y destino elegidos en el lienzo
  createBetween?: { sourceDeviceId: ID; targetDeviceId: ID };
}

export default function ConnectionForm({ visible, onClose, connectionId, createBetween }: Props) {
  const connection = useDataStore((s) => (connectionId ? s.connections[connectionId] : undefined));
  const deviceModels = useDataStore((s) => s.deviceModels);
  const devices = useDataStore((s) => s.devices);
  const addConnection = useDataStore((s) => s.addConnection);
  const updateConnection = useDataStore((s) => s.updateConnection);
  const deleteConnection = useDataStore((s) => s.deleteConnection);
  const updateDevice = useDataStore((s) => s.updateDevice);

  const cableTypes = useCatalogStore((s) => s.cableTypes);
  const fichas = useCatalogStore((s) => s.fichas);
  const connections = useDataStore((s) => s.connections);
  const addCableType = useCatalogStore((s) => s.addCableType);
  const protocols = useCatalogStore((s) => s.protocols);
  const addProtocol = useCatalogStore((s) => s.addProtocol);
  const portTypes = useCatalogStore((s) => s.portTypes);

  const [name, setName] = useState("");
  const [cableTypeId, setCableTypeId] = useState("cable_utp");
  // color elegido a mano; null = el de su tipo
  const [color, setColor] = useState<string | null>(null);
  const [protocolId, setProtocolId] = useState<string | undefined>(undefined);
  const [sourcePort, setSourcePort] = useState("");
  const [targetPort, setTargetPort] = useState("");
  const [physicalLabel, setPhysicalLabel] = useState("");
  const [photos, setPhotos] = useState<Connection["photos"]>([]);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [formError, setFormError] = useState<string | undefined>(undefined);
  const [portSetupVisible, setPortSetupVisible] = useState(false);

  useEffect(() => {
    if (!visible) return;
    setName(connection?.name ?? "");
    setCableTypeId(connection?.cableTypeId ?? "cable_utp");
    setColor(connection?.colorManual && connection.color ? connection.color : null);
    setProtocolId(connection?.protocolId);
    setSourcePort(connection?.sourcePort ?? "");
    setTargetPort(connection?.targetPort ?? "");
    setPhysicalLabel(connection?.physicalLabel ?? "");
    setPhotos(connection?.photos ?? []);
    setConfirmingDelete(false);
    setFormError(undefined);
    setPortSetupVisible(false);
    // al crear la conexión, si algún dispositivo no tiene puertos se pide
    // registrarlos antes de poder trazar el trazo.
    if (!connectionId && createBetween) {
      const sp = devices[createBetween.sourceDeviceId]?.ports ?? [];
      const tp = devices[createBetween.targetDeviceId]?.ports ?? [];
      if (sp.length === 0 || tp.length === 0) setPortSetupVisible(true);
    }
  }, [visible, connectionId]);

  const deviceLabel = (id: ID) => {
    const d = devices[id];
    const m = d ? deviceModels[d.modelId] : undefined;
    return m ? `${m.name}${d?.serialNumber ? " · " + d.serialNumber : ""}` : id;
  };

  const source = connection?.sourceDeviceId ?? createBetween?.sourceDeviceId;
  const target = connection?.targetDeviceId ?? createBetween?.targetDeviceId;

  const hasPorts = (deviceId: ID | undefined) => {
    const d = deviceId ? devices[deviceId] : undefined;
    return (d?.ports ?? []).length > 0;
  };

  const clearPortError = (setPort: (v: string) => void) => (v: string) => {
    setPort(v);
    setFormError(undefined);
  };

  /** pide registrar puertos en ambos dispositivos y, al crear, traza la
   *  conexión llenando los campos puerto origen y puerto destino. */
  const confirmPortSetup = (srcPorts: DevicePort[], tgtPorts: DevicePort[]) => {
    if (source) updateDevice(source, { ports: srcPorts });
    if (target) updateDevice(target, { ports: tgtPorts });
    const sp = srcPorts[0]?.name ?? "";
    const tp = tgtPorts[0]?.name ?? "";
    const finalSourcePort = sourcePort.trim() || sp;
    const finalTargetPort = targetPort.trim() || tp;
    setSourcePort(finalSourcePort);
    setTargetPort(finalTargetPort);
    setPortSetupVisible(false);
    setFormError(undefined);
    if (!connectionId && source && target) {
      addConnection({
        name: name.trim() || undefined,
        cableTypeId,
        ...(color ? { color, colorManual: true } : {}),
        protocolId,
        sourceDeviceId: source,
        sourcePort: finalSourcePort || undefined,
        targetDeviceId: target,
        targetPort: finalTargetPort || undefined,
        physicalLabel: physicalLabel.trim() || undefined,
        photos: esBeta ? photos : undefined,
      });
      onClose();
    }
  };

  /** chips con los puertos configurados del dispositivo, para rellenar el campo de puerto. */
  const renderPortChips = (deviceId: ID | undefined, port: string, setPort: (v: string) => void) => {
    const d = deviceId ? devices[deviceId] : undefined;
    const ports = d?.ports ?? [];
    if (ports.length === 0) return null;
    return (
      <View style={styles.portChips}>
        {ports.map((p) => {
          const type = portTypes.find((t) => t.id === p.typeId);
          const label = [p.name, p.number ? `#${p.number}` : "", type?.label].filter(Boolean).join(" · ");
          const selected = port === p.name;
          return (
            <TouchableOpacity
              key={p.id}
              style={[styles.portChip, selected && styles.portChipSelected]}
              onPress={() => setPort(port === p.name ? "" : p.name)}
            >
              <Text style={selected ? styles.portChipTextSelected : styles.portChipText}>{label}</Text>
            </TouchableOpacity>
          );
        })}
      </View>
    );
  };

  const save = () => {
    if (!source || !target) return;
    // al crear, el usuario debe seleccionar los puertos origen y destino.
    if (!connectionId && (!sourcePort.trim() || !targetPort.trim())) {
      setFormError("Selecciona el puerto origen y el puerto destino. Si algún dispositivo aún no tiene puertos, regístralos primero.");
      return;
    }
    // un conector físico no admite más cables de los que caben (QA-01)
    const ocupado = hallazgoOcupacion(connections, devices, fichas,
      { deviceId: source, portId: sourcePort.trim() }, { deviceId: target, portId: targetPort.trim() }, connectionId);
    if (ocupado) { setFormError(`${ocupado.mensaje} ${ocupado.sugerencia}`); return; }
    // un puerto marcado en campo no admite un cable nuevo ni que se mueva uno a él
    for (const [deviceId, portId, previo] of [[source, sourcePort.trim(), connection?.sourcePort], [target, targetPort.trim(), connection?.targetPort]] as const) {
      const marca = portId && portId !== previo ? marcaDePuerto(devices[deviceId], fichas[devices[deviceId]?.modelId], portId) : undefined;
      if (marca) { setFormError(mensajeBloqueo(marca, `El puerto ${portId}`)); return; }
    }
    const data: Omit<Connection, "id"> = {
      name: name.trim() || undefined,
      cableTypeId,
      // "Por defecto" deja el color que ya tenía (el de su tipo) y el dibujo vuelve a usar el del tipo
      color: color ?? (connection?.colorManual ? undefined : connection?.color),
      colorManual: !!color,
      protocolId,
      sourceDeviceId: source,
      sourcePort: sourcePort.trim() || undefined,
      targetDeviceId: target,
      targetPort: targetPort.trim() || undefined,
      physicalLabel: physicalLabel.trim() || undefined,
      photos: esBeta ? photos : undefined,
    };
    if (connectionId) {
      updateConnection(connectionId, data);
      // el otro conductor de un cable con plug toma el mismo color
      idsDelCable(connections, devices, fichas, connectionId).filter(id => id !== connectionId)
        .forEach(id => updateConnection(id, { color: data.color ?? connections[id].color, colorManual: data.colorManual }));
    }
    else addConnection(data);
    onClose();
  };

  const remove = () => {
    if (!connectionId) return;
    idsDelCable(connections, devices, fichas, connectionId).forEach(deleteConnection);
    onClose();
  };

  return (
    <>
      <FormModal visible={visible} title={connectionId ? "Editar conexión" : "Nueva conexión"} onClose={onClose} onSave={save} onDelete={connectionId ? () => setConfirmingDelete(true) : undefined}>
        {source && target && (
          <Text style={{ fontSize: 13, color: "#374151", marginBottom: 14 }}>
            {deviceLabel(source)}  ➜  {deviceLabel(target)}
          </Text>
        )}
        {!!formError && <Text style={styles.formError}>{formError}</Text>}
        <LabeledInput label="Nombre" value={name} onChangeText={setName} placeholder="Opcional" />
        <CatalogPicker label="Tipo de cable" options={cableTypes} value={cableTypeId} onChange={setCableTypeId} onCreateOther={(l) => addCableType(l).id} />
        <Text style={styles.etiquetaColor}>Color del cable</Text>
        <View style={{ marginBottom: 14 }}><SelectorColorCable valor={color} onCambiar={setColor} /></View>
        <CatalogPicker label="Protocolo" options={protocols} value={protocolId} onChange={setProtocolId} onCreateOther={(l) => addProtocol(l).id} placeholder="Opcional" />
        <LabeledInput label="Puerto origen" value={sourcePort} onChangeText={clearPortError(setSourcePort)} placeholder="Selecciona un puerto del dispositivo" />
        {renderPortChips(source, sourcePort, clearPortError(setSourcePort))}
        {source && !hasPorts(source) && (
          <TouchableOpacity onPress={() => setPortSetupVisible(true)} style={styles.registerLink}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Plus size={16} color="#2563EB" /><Text style={styles.link}>Registrar puertos del dispositivo origen</Text></View>
          </TouchableOpacity>
        )}
        <LabeledInput label="Puerto destino" value={targetPort} onChangeText={clearPortError(setTargetPort)} placeholder="Selecciona un puerto del dispositivo" />
        {renderPortChips(target, targetPort, clearPortError(setTargetPort))}
        {target && !hasPorts(target) && (
          <TouchableOpacity onPress={() => setPortSetupVisible(true)} style={styles.registerLink}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}><Plus size={16} color="#2563EB" /><Text style={styles.link}>Registrar puertos del dispositivo destino</Text></View>
          </TouchableOpacity>
        )}
        <LabeledInput label="Etiqueta física" value={physicalLabel} onChangeText={setPhysicalLabel} placeholder="Texto de la etiqueta en el cable" />
        {esBeta ? <PhotoPicker label="Fotos del cable" photos={photos ?? []} onChange={setPhotos} /> : null}
      </FormModal>

      <ConfirmDialog
        visible={confirmingDelete}
        title="Eliminar conexión"
        message="¿Deseas eliminar este trazo?"
        onClose={() => setConfirmingDelete(false)}
        buttons={[
          { label: "Cancelar", style: "cancel", onPress: () => {} },
          { label: "Eliminar", style: "destructive", onPress: remove },
        ]}
      />

      <PortSetupBubble
        visible={portSetupVisible}
        sourceDeviceId={source}
        targetDeviceId={target}
        onClose={() => setPortSetupVisible(false)}
        onConfirm={confirmPortSetup}
      />
    </>
  );
}

const styles = StyleSheet.create({
  etiquetaColor: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 6 },
  formError: { color: "#DC2626", fontSize: 13, fontWeight: "600", marginBottom: 12 },
  link: { color: "#2563EB", fontWeight: "600", fontSize: 14 },
  registerLink: { marginTop: -8, marginBottom: 12, alignSelf: "flex-start" },
  portChips: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 12 },
  portChip: {
    borderWidth: 1,
    borderColor: "#D1D5DB",
    borderRadius: 16,
    paddingHorizontal: 10,
    paddingVertical: 6,
    backgroundColor: "#fff",
  },
  portChipSelected: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  portChipText: { fontSize: 12, color: "#111827" },
  portChipTextSelected: { fontSize: 12, color: "#fff", fontWeight: "700" },
});
