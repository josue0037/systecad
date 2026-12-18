import React, { useEffect, useMemo, useState } from "react";
import { useEsperado } from "../utils/useEsperado";
import { View, Text, TouchableOpacity, StyleSheet, TextInput } from "react-native";
import FormModal from "../components/FormModal";
import LabeledInput from "../components/LabeledInput";
import CatalogPicker from "../components/CatalogPicker";
import SimplePicker from "../components/SimplePicker";
import ConfirmDialog from "../components/ConfirmDialog";
import InsigniaNueva from "../components/InsigniaNueva";
import { useUiStore } from "../store/uiStore";
import { useDataStore } from "../store/dataStore";
import { useCatalogStore } from "../store/catalogStore";
import { DeviceConfigField, DeviceInstance, DeviceModel, DevicePort, DeviceStatus, ID } from "../types";
import { genId } from "../utils/id";
import { agregarEliminador } from "../utils/eliminador";
import { comprimirSiNecesario } from "../utils/image";
import { esBeta } from "../../beta/modo";
import { subirFotoTopologia } from "../../beta/fotos-api";
import { TopologyIcon } from "../components/TopologyIcon";
import { Plus, Search, X } from "lucide-react-native";
import * as ImagePicker from "expo-image-picker";
import { buscarModelos, calcularPresupuestos, describirAlimentacion, FichaModeloSchema, resolverEnergia, type FichaModelo } from "@compuzells/core";
import { obtenerFicha } from "../../lib/fichas";
import { conexionesActivas } from "../utils/estados";
import ImagePreview from "../components/ImagePreview";

/** Nombre corto del modelo para el selector: marca y modelo si existen, no la descripción larga del proveedor. */
const nombreCorto = (m: DeviceModel) => (m.model ? `${m.brand ?? ""} ${m.model}`.trim() : m.name);

interface Props {
  visible: boolean;
  onClose: () => void;
  deviceId?: ID;
  createAt?: { x: number; y: number; buildingId?: ID; containerId?: ID };
  /** acceso directo al Catálogo general (solo si el anfitrión lo provee) */
  onIrCatalogo?: () => void;
  /** Equipo recién creado y, si llegó con él, su eliminador (para acomodarlos juntos). */
  onCreated?: (id: ID, eliminadorId?: ID) => void;
}

const STATUS_OPTIONS: { id: DeviceStatus; label: string; color: string }[] = [
  { id: "operativo", label: "Operativo", color: "#16A34A" },
  { id: "mantenimiento", label: "En mantenimiento", color: "#D97706" },
  { id: "falla", label: "Falla", color: "#DC2626" },
  { id: "retirado", label: "Retirado", color: "#6B7280" },
];

const GRUPOS_ALIMENTACION: Record<string, string> = {
  'linea-ca': 'Líneas de alimentación CA', 'linea-cd': 'Líneas de alimentación CD',
  toma: 'Contactos y distribución', eliminador: 'Eliminadores CA a CD',
  'inyector-fuente': 'Inyectores PoE con fuente', 'convertidor-cd': 'Convertidores CD',
};

/** Foto del modelo elegido, fija arriba del formulario: se sigue viendo al
 *  desplazarse por la lista de modelos y cambia al tocar otro. */
function FotoModelo({ modelo }: { modelo?: DeviceModel }) {
  return (
    <View style={styles.fotoFija} testID="foto-modelo">
      {modelo?.photo
        ? <ImagePreview accessibilityLabel={`Foto de ${nombreCorto(modelo)}`} uri={modelo.photo} imageStyle={styles.foto} resizeMode="contain" compact
            alternativa={<View style={[styles.foto, styles.fotoVacia]}><TopologyIcon name={modelo.icon ?? "cable"} size={36} color="#94A3B8" /></View>} />
        : <View style={[styles.foto, styles.fotoVacia]}><TopologyIcon name={modelo?.icon ?? "cable"} size={36} color="#94A3B8" /></View>}
      <View style={{ flex: 1, gap: 2 }}>
        <Text style={styles.fotoNombre} numberOfLines={2}>{modelo ? nombreCorto(modelo) : "Elige un modelo"}</Text>
        <Text style={styles.hint} numberOfLines={2}>{!modelo ? "Toca un modelo de la lista para ver su foto." : modelo.photo ? "Foto de referencia del catálogo." : "Este modelo aún no tiene foto."}</Text>
      </View>
    </View>
  );
}

export default function DeviceForm({ visible, onClose, deviceId, createAt, onIrCatalogo, onCreated }: Props) {
  const device = useDataStore((s) => (deviceId ? s.devices[deviceId] : undefined));
  const deviceModels = useDataStore((s) => s.deviceModels);
  const buildingsRecord = useDataStore((s) => s.buildings);
  const containersRecord = useDataStore((s) => s.containers);
  const buildings = Object.values(buildingsRecord);
  const allContainers = Object.values(containersRecord);
  const addDevice = useDataStore((s) => s.addDevice);
  const updateDevice = useDataStore((s) => s.updateDevice);
  const deleteDevice = useDataStore((s) => s.deleteDevice);

  const configFieldKeys = useCatalogStore((s) => s.configFieldKeys);
  const addConfigFieldKey = useCatalogStore((s) => s.addConfigFieldKey);
  const portTypes = useCatalogStore((s) => s.portTypes);
  const fichasCatalogo = useCatalogStore((s) => s.fichas);
  const clasificaciones = useCatalogStore((s) => s.classifications);
  const addPortType = useCatalogStore((s) => s.addPortType);

  // --- selección / creación de modelo (atributos compartidos) ---
  const [modelId, setModelId] = useState<string | undefined>(undefined);
  const fichasVistas = useUiStore((s) => s.fichasVistas);
  const marcarFichaVista = useUiStore((s) => s.marcarFichaVista);

  // --- atributos de instancia ---
  const [serialNumber, setSerialNumber] = useState("");
  const [locationNote, setLocationNote] = useState("");
  const [observations, setObservations] = useState("");
  const [notes, setNotes] = useState("");
  const [photos, setPhotos] = useState<{ id: string; uri: string }[]>([]);
  const [status, setStatus] = useState<DeviceStatus>("operativo");
  const [config, setConfig] = useState<DeviceConfigField[]>([]);
  const [ports, setPorts] = useState<DevicePort[]>([]);
  const [ajustes, setAjustes] = useState<Record<string, string>>({});
  const [ajustesDisponibles, setAjustesDisponibles] = useState<NonNullable<FichaModelo["ajustes"]>>([]);
  const [puertosFicha, setPuertosFicha] = useState<FichaModelo["puertos"]>([]);
  const connections = useDataStore((s) => s.connections);
  const devices = useDataStore((s) => s.devices);
  const [cargandoFicha, setCargandoFicha] = useState(false);
  const [falloFicha, setFalloFicha] = useState(false);

  // --- ubicación (dónde vive este dispositivo en la jerarquía) ---
  const [buildingId, setBuildingId] = useState<string | undefined>(undefined);
  const [containerId, setContainerId] = useState<string | undefined>(undefined);
  const [error, setError] = useState<string | undefined>(undefined);
  const [confirmingDelete, setConfirmingDelete] = useState(false);
  const [pickingPhoto, setPickingPhoto] = useState(false);

  const pickInstancePhoto = async (fromCamera: boolean) => {
    if (pickingPhoto) return;
    setPickingPhoto(true);
    setError(undefined);
    try {
      const permission = fromCamera
        ? await ImagePicker.requestCameraPermissionsAsync()
        : await ImagePicker.requestMediaLibraryPermissionsAsync();
      if (!permission.granted) {
        setError(fromCamera ? "Permite el acceso a la cámara para tomar una foto." : "Permite el acceso a las fotos para elegir una imagen.");
        return;
      }
      const result = fromCamera
        ? await ImagePicker.launchCameraAsync({ mediaTypes: ["images"], base64: true, quality: 0.6 })
        : await ImagePicker.launchImageLibraryAsync({ mediaTypes: ["images"], base64: true, quality: 0.6 });
      if (result.canceled) return;
      const asset = result.assets[0];
      const mime = asset.mimeType ?? "image/jpeg";
      if (!asset.base64 || !["image/jpeg", "image/png", "image/webp"].includes(mime)) { setError("Selecciona una foto JPG, PNG o WebP."); return; }
      const data = await comprimirSiNecesario(`data:${mime};base64,${asset.base64}`);
      if (data.length > 750000) { setError("La foto es demasiado grande. Usa una imagen menor de 550 KB."); return; }
      const uri = esBeta ? (await subirFotoTopologia(data)).uri : data;
      setPhotos((p) => [...p, { id: genId("ph"), uri }]);
    } catch (e) {
      setError((e as { message?: string })?.message ?? "No se pudo cargar la foto.");
    } finally {
      setPickingPhoto(false);
    }
  };

  // Por defecto solo los equipos MVP: los que ya tienen ficha y vista de conexiones.
  const [soloMvp, setSoloMvp] = useState(true);
  const [buscar, setBuscar] = useState("");
  const buscarEsperado = useEsperado(buscar);
  const todosModelos = useMemo(() => Object.values(deviceModels), [deviceModels]);
  const totalMvp = useMemo(() => todosModelos.filter((m) => m.mvp).length, [todosModelos]);
  const modelOptions = useMemo(
    () => (soloMvp ? todosModelos.filter((m) => m.mvp || m.id === modelId) : todosModelos),
    [todosModelos, soloMvp, modelId]
  );
  // la búsqueda recorre todo el catálogo, aunque esté marcado "Con vista de conexiones"
  const resultados = useMemo(() => {
    if (!buscarEsperado.trim()) return null;
    const etiqueta = new Map(clasificaciones.map((c) => [c.id, c.label]));
    return buscarModelos(todosModelos.map((m) => {
      const rol = fichasCatalogo[m.id]?.rol;
      return { ...m, extra: `${etiqueta.get(m.classificationId) ?? ""} ${rol ? GRUPOS_ALIMENTACION[rol] ?? "" : ""}` };
    }), buscarEsperado).map((m) => deviceModels[m.id]);
  }, [buscarEsperado, todosModelos, clasificaciones, fichasCatalogo, deviceModels]);
  // un solo resultado: se elige solo, para que "Guardar" no se quede con el modelo de antes
  useEffect(() => {
    const unico = resultados?.length === 1 ? resultados[0] : undefined;
    if (unico && unico.id !== modelId) { setModelId(unico.id); setAjustes({}); setError(undefined); }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [resultados]);
  const modelGroups = useMemo(() => {
    if (resultados) return resultados.length ? [[`Resultados (${resultados.length})`, resultados] as [string, DeviceModel[]]] : [];
    const grupos = new Map<string, DeviceModel[]>();
    for (const item of modelOptions) {
      const rol = fichasCatalogo[item.id]?.rol;
      const nombre = rol ? GRUPOS_ALIMENTACION[rol] ?? 'Equipos' : 'Equipos';
      grupos.set(nombre, [...(grupos.get(nombre) ?? []), item]);
    }
    return [...grupos];
  }, [modelOptions, fichasCatalogo, resultados]);
  const ayudaAlimentacion = useMemo(() => modelId && fichasCatalogo[modelId]
    ? describirAlimentacion(fichasCatalogo[modelId], ajustes) : undefined, [modelId, fichasCatalogo, ajustes]);
  const resumenElectrico = useMemo(() => {
    if (!deviceId || !modelId || !fichasCatalogo[modelId]) return undefined;
    const catalogo = Object.values(fichasCatalogo);
    const equipos = Object.values(devices).filter(d => fichasCatalogo[d.modelId]).map(d => ({
      id: d.id, modeloId: fichasCatalogo[d.modelId].id, ajustes: d.id === deviceId ? ajustes : d.ajustes,
    }));
    const cables = conexionesActivas(connections, devices).filter(c => c.sourcePort && c.targetPort).map(c => ({
      id: c.id, desde: c.sourceDeviceId, puertoDesde: c.sourcePort!, hacia: c.targetDeviceId, puertoHacia: c.targetPort!,
    }));
    const presupuesto = calcularPresupuestos(catalogo, equipos, cables).get(deviceId);
    const energia = resolverEnergia(catalogo, equipos, cables).equipos.get(deviceId);
    const ficha = fichasCatalogo[modelId];
    const tipo = ficha.puertos.some(p => p.tipo === 'ac' && p.sentido === 'salida') ? 'CA' : 'CD';
    const configurado = ajustes.voltaje ?? ficha.ajustes?.find(a => a.id === 'voltaje')?.defecto;
    const voltaje = presupuesto?.voltajeV ?? energia?.voltajeCA ?? energia?.voltajeEntrada ?? Number(configurado);
    return { tipo, voltaje: Number.isFinite(voltaje) ? voltaje : undefined,
      origen: energia?.origen, presupuesto };
  }, [deviceId, modelId, fichasCatalogo, devices, connections, ajustes]);

  useEffect(() => {
    if (!visible) return;
    setBuscar("");
    if (device) {
      setModelId(device.modelId);
      setSerialNumber(device.serialNumber ?? "");
      setLocationNote(device.locationNote ?? "");
      setObservations(device.observations ?? "");
      setNotes(device.notes ?? "");
      setPhotos(device.photos ?? []);
      setStatus(device.status);
      setConfig(device.config ?? []);
      setPorts(device.ports ?? []);
      setAjustes(device.ajustes ?? {});
      const dContainer = device.containerId ? allContainers.find((c) => c.id === device.containerId) : undefined;
      setContainerId(device.containerId);
      setBuildingId(device.buildingId ?? dContainer?.buildingId);
      setError(undefined);
      setConfirmingDelete(false);
    } else {
      setModelId(modelOptions[0]?.id);
      setSerialNumber("");
      setLocationNote("");
      setObservations("");
      setNotes("");
      setPhotos([]);
      setStatus("operativo");
      setConfig([]);
      setPorts([]);
      setAjustes({});
      setContainerId(createAt?.containerId);
      setBuildingId(createAt?.buildingId ?? (createAt?.containerId ? allContainers.find((c) => c.id === createAt.containerId)?.buildingId : undefined));
      setError(undefined);
      setConfirmingDelete(false);
    }
  }, [visible, deviceId]);

  useEffect(() => {
    if (!visible || !modelId) { setAjustesDisponibles([]); setPuertosFicha([]); return; }
    let active = true;
    setAjustesDisponibles([]);
    setCargandoFicha(true);
    setFalloFicha(false);
    void obtenerFicha(modelId)
      .then((ficha) => {
        if (!active) return;
        const parsed = FichaModeloSchema.safeParse(ficha);
        setAjustesDisponibles(parsed.success ? parsed.data.ajustes ?? [] : []);
        setPuertosFicha(parsed.success ? parsed.data.puertos : []);
      })
      .catch((cause) => {
        if (active) {
          setFalloFicha(true);
          setError((cause as { message?: string })?.message ?? "No se pudo cargar la ficha del modelo.");
        }
      })
      .finally(() => { if (active) setCargandoFicha(false); });
    return () => { active = false; };
  }, [visible, modelId]);

  const save = () => {
    const finalModelId = modelId;
    if (!finalModelId || !deviceModels[finalModelId]) { setError("Selecciona un modelo del catálogo general."); return; }
    if (cargandoFicha) { setError("Espera a que se cargue la ficha del modelo."); return; }
    if (falloFicha) { setError("No se pudo cargar la ficha del modelo. Inténtalo de nuevo."); return; }
    const ajustesValidos = Object.fromEntries(Object.entries(ajustes).filter(([id, valor]) =>
      ajustesDisponibles.some(definicion => definicion.id === id && definicion.opciones.some(opcion => opcion.valor === valor))));
    const data: Omit<DeviceInstance, "id" | "photos" | "config"> = {
      modelId: finalModelId,
      ajustes: ajustesValidos,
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
      // cambiar el estado desde Editar también deja la fecha del cambio
      const cambio = device && device.status !== status ? { estadoCambio: { fecha: new Date().toISOString() } } : {};
      updateDevice(deviceId, { ...data, photos, config, ports, ...cambio });
    } else {
      const created = addDevice(data);
      updateDevice(created.id, { photos, config, ports });
      // un router de un solo jack llega con su eliminador de fábrica ya conectado
      const eliminadorId = agregarEliminador(created.id);
      onCreated?.(created.id, eliminadorId);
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
      <FormModal visible={visible} title={deviceId ? "Editar dispositivo" : "Nuevo dispositivo"} onClose={onClose} onSave={save} onDelete={deviceId ? () => setConfirmingDelete(true) : undefined}
        fijo={<FotoModelo modelo={modelId ? deviceModels[modelId] : undefined} />}>
        {!!error && <Text style={styles.formError}>{error}</Text>}
        {/* ---------- Modelo (atributos compartidos) ---------- */}
      <Text style={styles.section}>Modelo de dispositivo</Text>
      <View style={styles.buscarCaja}>
        <Search size={16} color="#64748B" />
        <TextInput
          value={buscar}
          onChangeText={setBuscar}
          placeholder="Buscar por nombre, marca o modelo"
          placeholderTextColor="#94A3B8"
          accessibilityLabel="Buscar modelo de dispositivo"
          testID="buscar-modelo"
          autoCorrect={false}
          autoCapitalize="none"
          returnKeyType="search"
          style={styles.buscarInput}
        />
        {buscar ? (
          <TouchableOpacity accessibilityRole="button" accessibilityLabel="Borrar búsqueda" onPress={() => setBuscar("")} style={styles.buscarBorrar}>
            <X size={16} color="#475569" />
          </TouchableOpacity>
        ) : null}
      </View>
      {resultados && !resultados.length ? (
        <Text style={styles.sinResultados}>No hay modelos con «{buscar.trim()}». Revisa cómo se escribe o busca solo la marca o el modelo.</Text>
      ) : null}
      {resultados ? null : <View style={styles.filtroRow}>
        {([
          [true, `Con vista de conexiones (${totalMvp})`],
          [false, `Todo el catálogo (${todosModelos.length})`],
        ] as const).map(([valor, texto]) => (
          <TouchableOpacity
            key={texto}
            accessibilityRole="button"
            accessibilityState={{ selected: soloMvp === valor }}
            style={[styles.filtroChip, soloMvp === valor && styles.filtroChipActivo]}
            onPress={() => setSoloMvp(valor)}
          >
            <Text style={soloMvp === valor ? styles.filtroTextoActivo : styles.filtroTexto}>{texto}</Text>
          </TouchableOpacity>
        ))}
      </View>}
      {modelGroups.map(([grupo, opciones]) => (
        <View key={grupo}>
          <Text style={styles.section}>{grupo}</Text>
          <View style={styles.modelGrid}>
          {opciones.map((item) => (
            <TouchableOpacity
              key={item.id}
              style={[styles.modelChip, item.id === modelId && styles.modelChipSelected]}
              onPress={() => {
                if (item.nuevaDesde) marcarFichaVista(item.id);
                if (item.id !== modelId) { setModelId(item.id); setAjustes({}); setError(undefined); }
              }}
              accessibilityLabel={item.name}
            >
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <TopologyIcon name={item.icon ?? "cable"} size={16} color={item.id === modelId ? "#fff" : "#334155"} />
                <Text numberOfLines={1} style={item.id === modelId ? styles.modelChipTextSelected : styles.modelChipText}>
                  {nombreCorto(item)}
                </Text>
                {item.nuevaDesde && !fichasVistas.includes(item.id) ? <InsigniaNueva /> : null}
              </View>
            </TouchableOpacity>
          ))}
          </View>
        </View>
      ))}
      <View style={styles.sharedRow}>
        <Text style={[styles.hint, { flex: 1 }]}>Los datos compartidos, iconos y la foto de referencia se administran en Catálogo general.</Text>
        {onIrCatalogo && (
          <TouchableOpacity
            disabled={pickingPhoto}
            onPress={() => {
              onClose();
              onIrCatalogo();
            }}
            style={styles.catalogBtn}
          >
            <Text style={styles.link}>Ir al catálogo</Text>
          </TouchableOpacity>
        )}
      </View>

      {/* ---------- Instancia ---------- */}
      <Text style={styles.section}>Datos de esta instancia</Text>
      {ajustesDisponibles.map((ajuste) => (
        <SimplePicker
          key={ajuste.id}
          label={ajuste.nombre}
          options={ajuste.opciones.map((opcion) => ({
            id: opcion.valor,
            label: opcion.valor === ajuste.defecto && !opcion.etiqueta.includes("(fábrica)")
              ? `${opcion.etiqueta} (fábrica)` : opcion.etiqueta,
          }))}
          value={ajustes[ajuste.id] ?? ajuste.defecto}
          noneLabel="Usar valor de fábrica"
          onChange={(valor) => setAjustes((actuales) => {
            const siguientes = { ...actuales };
            if (!valor || valor === ajuste.defecto) delete siguientes[ajuste.id];
            else siguientes[ajuste.id] = valor;
            return siguientes;
          })}
        />
      ))}
      {ayudaAlimentacion && <View style={{ backgroundColor: '#EFF6FF', padding: 12, borderRadius: 8, marginBottom: 12 }}>
        <Text style={styles.section}>{ayudaAlimentacion.titulo}</Text>
        {ayudaAlimentacion.pasos.map((paso, indice) => <Text key={indice} style={styles.hint}>{indice + 1}. {paso}</Text>)}
        {ayudaAlimentacion.advertencia && <Text style={{ color: '#9A3412', fontWeight: '700', marginTop: 6 }}>
          {ayudaAlimentacion.advertencia}
        </Text>}
      </View>}
      {resumenElectrico && <View style={{ backgroundColor: '#F0FDF4', padding: 12, borderRadius: 8, marginBottom: 12 }}>
        <Text style={styles.section}>Alimentación de esta instancia</Text>
        <Text style={styles.hint}>Tipo: {resumenElectrico.tipo} · Voltaje: {resumenElectrico.voltaje ?? 'sin energía'} V</Text>
        <Text style={styles.hint}>Origen: {resumenElectrico.origen ?? 'sin fuente conectada'}</Text>
        <Text style={styles.hint}>Potencia usada: {resumenElectrico.presupuesto?.usadaW.toFixed(1) ?? '0'} W · disponible: {resumenElectrico.presupuesto?.disponibleW?.toFixed(1) ?? 'no declarada'} W</Text>
      </View>}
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

      {/* ---------- Fotos de esta instancia (únicas por dispositivo) ---------- */}
      <Text style={styles.section}>Fotos de esta instancia</Text>
      <Text style={styles.hint}>{esBeta
        ? "Fotos del equipo físico en esta ubicación. Las ven los técnicos autorizados del lienzo; la foto del catálogo es solo de referencia."
        : "Fotos del equipo físico que está en esta ubicación. Son propias de cada dispositivo; la foto del catálogo es solo de referencia."}</Text>
      {photos.map((p) => (
        <View key={p.id} style={styles.instancePhotoRow}>
          <ImagePreview accessibilityLabel="Foto de la instancia" uri={p.uri} imageStyle={styles.instancePhoto} resizeMode="cover" compact galeria={photos.map((x) => x.uri)} />
          <TouchableOpacity disabled={pickingPhoto} onPress={() => setPhotos(photos.filter((x) => x.id !== p.id))} style={styles.removeBtn}>
            <Text style={{ color: "#DC2626", fontSize: 15 }}>Quitar</Text>
          </TouchableOpacity>
        </View>
      ))}
      <View style={styles.photoActions}>
        <TouchableOpacity disabled={pickingPhoto} style={styles.photoChip} onPress={() => void pickInstancePhoto(false)}>
          <Text style={styles.link}>{pickingPhoto ? "Cargando…" : "Agregar foto"}</Text>
        </TouchableOpacity>
        <TouchableOpacity disabled={pickingPhoto} style={styles.photoChip} onPress={() => void pickInstancePhoto(true)}>
          <Text style={styles.link}>Tomar foto</Text>
        </TouchableOpacity>
      </View>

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

      {/* ---------- Puertos físicos del modelo (de la ficha) y su ocupación (QA-07) ---------- */}
      {puertosFicha.length > 0 && (
        <>
          <Text style={styles.section}>Puertos físicos del modelo</Text>
          <Text style={styles.hint}>Vienen de la ficha del equipo y son los que se dibujan en el lienzo. Para conectar, toca el puerto en el dibujo.</Text>
          <View style={styles.modelGrid}>
            {puertosFicha.map((p) => {
              const usos = deviceId ? Object.values(connections).filter((c) =>
                (c.sourceDeviceId === deviceId && c.sourcePort === p.id) || (c.targetDeviceId === deviceId && c.targetPort === p.id)) : [];
              const otro = usos[0] && deviceModels[devices[usos[0].sourceDeviceId === deviceId ? usos[0].targetDeviceId : usos[0].sourceDeviceId]?.modelId];
              return (
                <View key={p.id} style={[styles.puertoFisico, usos.length > 0 && styles.puertoOcupado]}>
                  <Text style={styles.puertoId}>{p.id}</Text>
                  <Text style={styles.puertoEstado}>{usos.length ? `ocupado → ${otro ? nombreCorto(otro) : "otro equipo"}` : "libre"}</Text>
                </View>
              );
            })}
          </View>
        </>
      )}

      {/* ---------- Puertos adicionales escritos a mano ---------- */}
      <Text style={styles.section}>{puertosFicha.length > 0 ? "Puertos adicionales (opcional)" : "Puertos"}</Text>
      {ports.length === 0 && (
        <Text style={styles.portEmpty}>{puertosFicha.length > 0
          ? "Solo si el equipo tiene puertos que no están en su ficha (por ejemplo, un módulo agregado)."
          : "Todavía no hay puertos. Agrégalos para describir a dónde se conectan los cables."}</Text>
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
  fotoFija: { flexDirection: "row", alignItems: "center", gap: 12, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  foto: { width: 140, height: 110, borderRadius: 8, backgroundColor: "#F8FAFC" },
  fotoVacia: { alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#E5E7EB", borderStyle: "dashed" },
  fotoNombre: { fontSize: 15, fontWeight: "800", color: "#111827" },
  puertoFisico: { borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 6, paddingHorizontal: 8, paddingVertical: 4, backgroundColor: "#FFF" },
  puertoOcupado: { borderColor: "#2563EB", backgroundColor: "#EFF6FF" },
  puertoId: { fontSize: 12, fontWeight: "700", color: "#1E293B", fontFamily: "monospace" },
  puertoEstado: { fontSize: 10, color: "#64748B" },
  modelGrid: { flexDirection: "row", flexWrap: "wrap", gap: 6, marginBottom: 8 },
  buscarCaja: { flexDirection: "row", alignItems: "center", gap: 8, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 10, paddingLeft: 12, backgroundColor: "#fff", marginBottom: 10, minHeight: 44 },
  // 16 px: en el iPhone una letra menor hace que el navegador agrande la página al tocar el campo
  buscarInput: { flex: 1, fontSize: 16, color: "#111827", paddingVertical: 10 },
  buscarBorrar: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  sinResultados: { fontSize: 13, color: "#64748B", marginBottom: 10 },
  filtroRow: { flexDirection: "row", gap: 6, marginBottom: 8, flexWrap: "wrap" },
  filtroChip: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 14, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#FFF" },
  filtroChipActivo: { backgroundColor: "#1E3A5F", borderColor: "#1E3A5F" },
  filtroTexto: { fontSize: 12, color: "#334155", fontWeight: "600" },
  filtroTextoActivo: { fontSize: 12, color: "#FFF", fontWeight: "700" },
  formError: { color: "#DC2626", fontSize: 13, fontWeight: "600", marginBottom: 12 },
  section: { fontSize: 14, fontWeight: "700", color: "#111827", marginTop: 8, marginBottom: 10 },
  label: { fontSize: 13, fontWeight: "600", color: "#374151", marginBottom: 4 },
  hint: { fontSize: 11, color: "#9CA3AF", marginTop: 4 },
  sharedRow: { flexDirection: "row", alignItems: "center", gap: 8, marginBottom: 6 },
  catalogBtn: { paddingVertical: 6, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: "#2563EB", backgroundColor: "#EFF6FF" },
  instancePhotoRow: { flexDirection: "row", alignItems: "center", gap: 12, marginBottom: 10 },
  instancePhoto: { width: 96, height: 72, borderRadius: 8, backgroundColor: "#eee" },
  photoActions: { flexDirection: "row", flexWrap: "wrap", gap: 8, marginBottom: 20 },
  photoChip: { minHeight: 40, justifyContent: "center", padding: 10, borderRadius: 8, borderWidth: 1, borderColor: "#CBD5E1", backgroundColor: "#fff" },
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
