import React, { useCallback, useEffect, useRef, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, GestureResponderEvent, PanResponder, Platform } from "react-native";
import { ZoomIn, ZoomOut, RotateCcw, Hand, MousePointer2 } from "lucide-react-native";
import AddMenu from "../components/AddMenu";
import CanvasNode from "../components/CanvasNode";
import NodeCard from "../components/NodeCard";
import GroupBox from "../components/GroupBox";
import ActionSheetModal from "../components/ActionSheetModal";
import GuideOverlay from "../components/GuideOverlay";
import ConnectionsLayer from "../components/ConnectionsLayer";
import DeviceConnectionsModal from "../components/DeviceConnectionsModal";
import RightCatalogOverlay from "../components/RightCatalogOverlay";
import FocusRing from "../components/FocusRing";
import BuildingForm from "../forms/BuildingForm";
import ContainerForm from "../forms/ContainerForm";
import DeviceForm from "../forms/DeviceForm";
import ConnectionForm from "../forms/ConnectionForm";
import DiagramSettingsForm from "../forms/DiagramSettingsForm";
import { useDataStore } from "../store/dataStore";
import { useCatalogStore } from "../store/catalogStore";
import { useUiStore } from "../store/uiStore";
import { Building, Container, ID } from "../types";

const CANVAS_W = 2400;
const CANVAS_H = 2400;

const STATUS_COLOR: Record<string, string> = {
  operativo: "#16A34A",
  mantenimiento: "#D97706",
  falla: "#DC2626",
  retirado: "#6B7280",
};

type HoverTarget = { id: ID; kind: "building" | "container" } | null;

const DEFAULT_HELP =
  "Tap en un objeto: opciones (sacar/editar) · Doble tap en lienzo: crear · Doble tap en objeto: editar · Arrastra sobre una caja: colocar dentro";

export default function CanvasScreen({ onIrCatalogo }: { onIrCatalogo?: () => void }) {
  const diagram = useDataStore((s) => s.diagram);
  const buildings = useDataStore((s) => s.buildings);
  const containers = useDataStore((s) => s.containers);
  const devices = useDataStore((s) => s.devices);
  const deviceModels = useDataStore((s) => s.deviceModels);
  const connections = useDataStore((s) => s.connections);
  const moveDevice = useDataStore((s) => s.moveDevice);
  const moveContainer = useDataStore((s) => s.moveContainer);
  const moveBuilding = useDataStore((s) => s.moveBuilding);
  const updateDevice = useDataStore((s) => s.updateDevice);
  const updateContainer = useDataStore((s) => s.updateContainer);
  const releaseDevice = useDataStore((s) => s.releaseDevice);
  const releaseContainer = useDataStore((s) => s.releaseContainer);

  const containerTypes = useCatalogStore((s) => s.containerTypes);
  const classifications = useCatalogStore((s) => s.classifications);
  const getDeviceTypes = useCatalogStore((s) => s.getDeviceTypes);

  const guideSeen = useUiStore((s) => s.guideSeen);
  const dismissGuide = useUiStore((s) => s.dismissGuide);

  // ---- menú de doble tap (crear algo suelto en el lienzo) ----
  const [menu, setMenu] = useState<{ visible: boolean; x: number; y: number }>({ visible: false, x: 0, y: 0 });
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);

  // ---- menú "+" de un edificio (contenedor o dispositivo dentro de él) ----
  const [buildingAddMenu, setBuildingAddMenu] = useState<{ visible: boolean; buildingId?: ID }>({ visible: false });

  // ---- modales de edición/creación ----
  const [buildingForm, setBuildingForm] = useState<{ visible: boolean; id?: ID; at?: { x: number; y: number } }>({ visible: false });
  const [containerForm, setContainerForm] = useState<{ visible: boolean; id?: ID; at?: { x: number; y: number; buildingId?: ID } }>({ visible: false });
  const [deviceForm, setDeviceForm] = useState<{ visible: boolean; id?: ID; at?: { x: number; y: number; buildingId?: ID; containerId?: ID } }>({ visible: false });
  const [connectionForm, setConnectionForm] = useState<{ visible: boolean; id?: ID; between?: { sourceDeviceId: ID; targetDeviceId: ID } }>({ visible: false });
  const [diagramSettings, setDiagramSettings] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);

  // ---- modo conectar dispositivos ----
  const [connectMode, setConnectMode] = useState(false);
  const [pendingSource, setPendingSource] = useState<ID | null>(null);

  // ---- guía de bienvenida ----
  const [showGuide, setShowGuide] = useState(() => !guideSeen);

  // ---- arrastre con contención: tamaños medidos + objetivo resaltado ----
  const boxSizes = useRef<Record<ID, { width: number; height: number }>>({});
  const [hoverTarget, setHoverTarget] = useState<HoverTarget>(null);
  const [draggingKind, setDraggingKind] = useState<"device" | "container" | null>(null);
  const [dropPrompt, setDropPrompt] = useState<{ deviceId: ID; buildingId: ID } | null>(null);

  // ---- menú de acciones de un objeto (sacar al lienzo / editar) ----
  const [objectMenu, setObjectMenu] = useState<{ type: "device" | "container" | "building"; id: ID } | null>(null);

  // al empezar a arrastrar un elemento, cerramos el menú abierto: el gesto
  // es "mover", no "abrir opciones", y el tap retrasado del clic previo no
  // debe dejar la burbuja flotando mientras arrastras
  const closeObjectMenuOnDrag = () => setObjectMenu(null);

  // ---- desglose de conexiones de un dispositivo ----
  const [connectionsModal, setConnectionsModal] = useState<{ deviceId: ID } | null>(null);

  // ---- menú de conexiones entre el mismo par de dispositivos (trazo solapado) ----
  const [connectionMenu, setConnectionMenu] = useState<{ connectionId: ID } | null>(null);

  // ---- navegación del lienzo (Zoom & Pan) ----
  const [zoomLevel, setZoomLevel] = useState(1);
  const [navMode, setNavMode] = useState<"edit" | "pan">("edit");

  const handleZoomIn = () => setZoomLevel((v) => Math.min(v + 0.2, 3));
  const handleZoomOut = () => setZoomLevel((v) => Math.max(v - 0.2, 0.5));
  const handleZoomReset = () => setZoomLevel(1);


  // ---- origen del lienzo en coordenadas de ventana (para los vértices) ----
  const [canvasOrigin, setCanvasOrigin] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<View | null>(null);

  // ---- foco: clic en el panel lateral → centrar y resaltar en el lienzo ----
  const [focusHighlight, setFocusHighlight] = useState<
    { kind: "building" | "container" | "device" | "connection"; id: ID; nonce: number } | null
  >(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hScrollRef = useRef<ScrollView | null>(null);
  const vScrollRef = useRef<ScrollView | null>(null);
  const viewSize = useRef({ w: 800, h: 600 });
  const scrollOffset = useRef({ x: 0, y: 0 });
  const panStart = useRef({ x: 0, y: 0 });
  const panResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { panStart.current = { ...scrollOffset.current }; },
    onPanResponderMove: (_, gesture) => {
      hScrollRef.current?.scrollTo({ x: Math.max(0, panStart.current.x - gesture.dx), animated: false });
      vScrollRef.current?.scrollTo({ y: Math.max(0, panStart.current.y - gesture.dy), animated: false });
    },
  })).current;
  const clearFocus = useCallback(() => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
    setFocusHighlight(null);
  }, []);
  const measureCanvas = useCallback(() => {
    const node = canvasRef.current;
    if (!node) return;
    try {
      node.measureInWindow((x, y) =>
        setCanvasOrigin((prev) => (prev.x === x && prev.y === y ? prev : { x, y }))
      );
    } catch {
      // en algunos navegadores medir durante el despintado falla silenciosamente
    }
  }, []);
  const scrollLock = useRef(false);
  const handleCanvasScroll = useCallback(() => {
    if (scrollLock.current) return;
    scrollLock.current = true;
    requestAnimationFrame(() => {
      scrollLock.current = false;
      measureCanvas();
    });
  }, [measureCanvas]);

  useEffect(() => {
    const t1 = setTimeout(measureCanvas, 80);
    const t2 = setTimeout(measureCanvas, 400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [measureCanvas]);

  // ---- confirmación visual de acciones ----
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showStatus = useCallback((msg: string) => {
    if (statusTimer.current) clearTimeout(statusTimer.current);
    setStatusMessage(msg);
    statusTimer.current = setTimeout(() => setStatusMessage(null), 2800);
  }, []);

  // listas derivadas
  const buildingsList = Object.values(buildings);
  const containersList = Object.values(containers);
  const devicesList = Object.values(devices);
  const topLevelContainers = containersList.filter((c) => !c.buildingId);
  const topLevelDevices = devicesList.filter((d) => !d.containerId && !d.buildingId);
  const isEmptyCanvas = buildingsList.length === 0 && containersList.length === 0 && devicesList.length === 0;

  const handleBackgroundPress = (evt: GestureResponderEvent) => {
    if (navMode === "pan") return;
    const { locationX, locationY } = evt.nativeEvent;
    const now = Date.now();
    if (
      lastTap.current &&
      now - lastTap.current.time < 300 &&
      Math.hypot(locationX - lastTap.current.x, locationY - lastTap.current.y) < 30
    ) {
      setMenu({ visible: true, x: locationX, y: locationY });
      lastTap.current = null;
    } else {
      lastTap.current = { time: now, x: locationX, y: locationY };
    }
  };

  // ---- taps sobre dispositivos: sencillo = seleccionar (al conectar),
  //      doble = editar ----
  const connectTapDevice = (id: ID) => {
    if (!pendingSource) {
      setPendingSource(id);
    } else if (pendingSource !== id) {
      setConnectionForm({ visible: true, between: { sourceDeviceId: pendingSource, targetDeviceId: id } });
      setPendingSource(null);
      setConnectMode(false);
    }
  };

  const handleDeviceSingleTap = (id: ID) => {
    if (navMode === "pan") return; // Bloquear interacción en modo manita
    if (connectMode) {
      connectTapDevice(id);
      return;
    }
    // un tap sobre un dispositivo abre el menú de acciones
    setObjectMenu({ type: "device", id });
  };

  const handleDeviceDoubleTap = (id: ID) => {
    if (connectMode) {
      connectTapDevice(id);
      return;
    }
    setDeviceForm({ visible: true, id });
  };

  const deviceLabel = (id: ID) => {
    const d = devices[id];
    const m = d ? deviceModels[d.modelId] : undefined;
    return m?.name ?? "Dispositivo";
  };

  // todas las conexiones entre la misma pareja de dispositivos (sin importar
  // la dirección), para mostrar un menú cuando el trazo las agrupa.
  const pairConnections = (connectionId: ID) => {
    const c = connections[connectionId];
    if (!c) return [];
    const a = c.sourceDeviceId;
    const b = c.targetDeviceId;
    return Object.values(connections).filter(
      (x) =>
        (x.sourceDeviceId === a && x.targetDeviceId === b) ||
        (x.sourceDeviceId === b && x.targetDeviceId === a)
    );
  };

  const handlePressConnection = (id: ID) => {
    const pair = pairConnections(id);
    if (pair.length > 1) setConnectionMenu({ connectionId: id });
    else setConnectionForm({ visible: true, id });
  };

  const connectionMenuData = (() => {
    if (!connectionMenu) return { title: "", actions: [] as { label: string; onPress: () => void }[] };
    const list = pairConnections(connectionMenu.connectionId);
    const first = connections[connectionMenu.connectionId];
    const a = first?.sourceDeviceId;
    const b = first?.targetDeviceId;
    const title = `Conexiones entre ${a ? deviceLabel(a) : "…"} y ${b ? deviceLabel(b) : "…"}`;
    const actions = list.map((c) => ({
      label: [c.name?.trim() || "Conexión", `${c.sourcePort ?? "?"} ➜ ${c.targetPort ?? "?"}`].filter(Boolean).join(" · "),
      onPress: () => setConnectionForm({ visible: true, id: c.id }),
    }));
    return { title, actions };
  })();

  // icono de un dispositivo a partir de su modelo (para el panel lateral)
  const deviceIcon = (modelId: ID) => {
    const m = deviceModels[modelId];
    if (!m) return "cable";
    const type = getDeviceTypes(m.classificationId).find((t) => t.id === m.typeId);
    return m.icon ?? type?.icon ?? classifications.find(c => c.id === m.classificationId)?.icon ?? "device";
  };

  // ---- menú de acciones del objeto (sacar al lienzo / editar) ----
  const objectMenuTitle = (() => {
    if (!objectMenu) return "";
    if (objectMenu.type === "device") return `Opción para "${deviceLabel(objectMenu.id)}"`;
    if (objectMenu.type === "container") return `Opción para "${containers[objectMenu.id]?.name ?? "el contenedor"}"`;
    return `Editar "${buildings[objectMenu.id]?.name ?? "el edificio"}"`;
  })();
  const objectMenuIsNested = (() => {
    if (!objectMenu) return false;
    if (objectMenu.type === "device") {
      const d = devices[objectMenu.id];
      return !!d && (!!d.containerId || !!d.buildingId);
    }
    if (objectMenu.type === "container") {
      const c = containers[objectMenu.id];
      return !!c && !!c.buildingId;
    }
    return false;
  })();

  const objectMenuActions = objectMenu
    ? [
        ...(objectMenu.type === "device"
          ? [
              {
                icon: "connections" as const,
                label: `Conexiones (${Object.values(connections).filter(
                  (c) => c.sourceDeviceId === objectMenu.id || c.targetDeviceId === objectMenu.id
                ).length})`,
                onPress: () => setConnectionsModal({ deviceId: objectMenu.id }),
              },
            ]
          : []),
        ...(objectMenuIsNested
          ? [
              {
                icon: "release" as const,
                label: "Sacar al lienzo",
                onPress: () => {
                  if (objectMenu.type === "device") releaseDevice(objectMenu.id);
                  else if (objectMenu.type === "container") releaseContainer(objectMenu.id);
                  setObjectMenu(null);
                },
              },
            ]
          : []),
        {
          icon: "edit" as const,
          label: "Editar",
          onPress: () => {
            if (objectMenu.type === "device") setDeviceForm({ visible: true, id: objectMenu.id });
            else if (objectMenu.type === "container") setContainerForm({ visible: true, id: objectMenu.id });
            else setBuildingForm({ visible: true, id: objectMenu.id });
            setObjectMenu(null);
          },
        },
      ]
    : [];

  // ---- geometría de las cajas (edificios/contenedores sueltos) ----
  const trackBox = (id: ID) => (w: number, h: number) => {
    boxSizes.current[id] = { width: w, height: h };
  };

  const inRect = (px: number, py: number, x: number, y: number, w: number, h: number, pad = 10) =>
    px >= x - pad && px <= x + w + pad && py >= y - pad && py <= y + h + pad;

  // Devuelve la caja (edificio o contenedor suelto) sobre la que "cae" el
  // punto (px,py). `inside` = el punto está dentro de la caja (se puede
  // contener); si no está dentro pero cerca del centro, se usa solo para
  // resaltar y guiar al usuario.
  const findDropTarget = useCallback(
    (px: number, py: number, allow: "any" | "building"): { id: ID; kind: "building" | "container"; inside: boolean } | null => {
      const NEAR = 90;
      const candidates: { target: { id: ID; kind: "building" | "container"; inside: boolean }; d: number }[] = [];
      const check = (id: ID, kind: "building" | "container", x: number, y: number) => {
        const size = boxSizes.current[id];
        if (!size) return;
        const cx = x + size.width / 2;
        const cy = y + size.height / 2;
        if (inRect(px, py, x, y, size.width, size.height)) {
          candidates.push({ target: { id, kind, inside: true }, d: 0 });
          return;
        }
        const d = Math.hypot(px - cx, py - cy);
        if (d <= NEAR) candidates.push({ target: { id, kind, inside: false }, d });
      };
      if (allow !== "building") {
        topLevelContainers.forEach((c) => check(c.id, "container", c.x, c.y));
      }
      buildingsList.forEach((b) => check(b.id, "building", b.x, b.y));
      candidates.sort((a, b) => a.d - b.d);
      return candidates[0]?.target ?? null;
    },
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [containers, buildings]
  );

  // handlers vivos durante el arrastre
  const handleDeviceDragMove = (x: number, y: number) => {
    setDraggingKind("device");
    setHoverTarget(findDropTarget(x, y, "any"));
  };

  const handleContainerDragMove = (x: number, y: number) => {
    setDraggingKind("container");
    setHoverTarget(findDropTarget(x, y, "building"));
  };

  const clearDrag = () => {
    setDraggingKind(null);
    setHoverTarget(null);
  };

  const containDevice = (deviceId: ID, target: { id: ID; kind: "building" | "container" }) => {
    if (target.kind === "container") {
      const c = containers[target.id];
      if (!c) return;
      updateDevice(deviceId, { containerId: c.id, buildingId: undefined });
      showStatus(`${deviceLabel(deviceId)} colocado dentro de "${c.name}"`);
    } else {
      const b = buildings[target.id];
      if (!b) return;
      updateDevice(deviceId, { containerId: undefined, buildingId: b.id });
      showStatus(`${deviceLabel(deviceId)} colocado dentro de "${b.name}"`);
    }
  };

  const handleDeviceDrop = (deviceId: ID, x: number, y: number) => {
    const target = findDropTarget(x, y, "any");
    if (!target) {
      clearDrag();
      return;
    }
    if (!target.inside) {
      // cerca de una caja pero sin soltar dentro: guiamos en lugar de contener
      showStatus("Suéltalo sobre la caja para colocarlo dentro de ella.");
      clearDrag();
      return;
    }
    if (target.kind === "container") {
      containDevice(deviceId, target);
      clearDrag();
      return;
    }
    // cae sobre un edificio: si tiene contenedores, dejamos que elija
    const b = buildings[target.id];
    const hasContainersInside = containersList.some((c) => c.buildingId === target.id);
    if (b && hasContainersInside) {
      setDropPrompt({ deviceId, buildingId: target.id });
      return; // el prompt se encarga de asignar y limpiar el arrastre
    }
    containDevice(deviceId, target);
    clearDrag();
  };

  const handleContainerDrop = (containerId: ID, x: number, y: number) => {
    const target = findDropTarget(x, y, "building");
    if (!target) {
      clearDrag();
      return;
    }
    if (!target.inside) {
      showStatus("Suéltalo sobre el edificio para guardarlo dentro de él.");
      clearDrag();
      return;
    }
    const b = buildings[target.id];
    if (b) {
      updateContainer(containerId, { buildingId: b.id });
      showStatus(`${containers[containerId]?.name ?? "Contenedor"} guardado dentro de "${b.name}"`);
    }
    clearDrag();
  };

  // ---- Posición ancla para dibujar una conexión ----
  const getAnchorPos = (deviceId: ID) => {
    const d = devices[deviceId];
    if (!d) return null;
    if (!d.containerId && !d.buildingId) return { x: d.x, y: d.y };
    if (d.containerId) {
      const c = containers[d.containerId];
      if (!c) return null;
      if (!c.buildingId) return { x: c.x, y: c.y };
      const b = buildings[c.buildingId];
      return b ? { x: b.x, y: b.y } : null;
    }
    if (d.buildingId) {
      const b = buildings[d.buildingId];
      return b ? { x: b.x, y: b.y } : null;
    }
    return null;
  };

// ---- Posición en el lienzo de un elemento elegido desde el panel lateral ----
  const focusAnchor = (kind: "building" | "container" | "device", id: ID): { x: number; y: number } | null => {
    if (kind === "building") {
      const b = buildings[id];
      return b ? { x: b.x, y: b.y } : null;
    }
    if (kind === "container") {
      const c = containers[id];
      if (!c) return null;
      if (c.buildingId) {
        const b = buildings[c.buildingId];
        return b ? { x: b.x, y: b.y } : null;
      }
      return { x: c.x, y: c.y };
    }
    return getAnchorPos(id);
  };

  const focusOnCanvas = (kind: "building" | "container" | "device" | "connection", id: ID) => {
    let anchor: { x: number; y: number } | null = null;
    if (kind === "connection") {
      const c = connections[id];
      if (c) {
        const a = getAnchorPos(c.sourceDeviceId);
        const b = getAnchorPos(c.targetDeviceId);
        if (a && b) anchor = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      }
    } else {
      anchor = focusAnchor(kind, id);
    }
    if (!anchor) return;
    const vw = viewSize.current.w;
    setSidebarOpen(false);
    const vh = viewSize.current.h;
    const tx = Math.max(0, Math.min((anchor.x + 40) * zoomLevel - vw / 2, Math.max(0, CANVAS_W * zoomLevel - vw)));
    const ty = Math.max(0, Math.min((anchor.y + 30) * zoomLevel - vh / 2, Math.max(0, CANVAS_H * zoomLevel - vh)));
    hScrollRef.current?.scrollTo({ x: tx, animated: true });
    vScrollRef.current?.scrollTo({ y: ty, animated: true });
    if (focusTimer.current) clearTimeout(focusTimer.current);
    setFocusHighlight({ kind, id, nonce: Date.now() });
    focusTimer.current = setTimeout(() => setFocusHighlight(null), 2800);
  };

  useEffect(() => () => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
  }, []);

  const deviceCard = (deviceId: ID) => {
    const d = devices[deviceId];
    if (!d) return null;
    const model = deviceModels[d.modelId];
    const type = model ? getDeviceTypes(model.classificationId).find((t) => t.id === model.typeId) : undefined;
    return (
      <NodeCard
        key={d.id}
        icon={deviceIcon(d.modelId)}
        title={model?.name ?? "Dispositivo"}
        subtitle={d.status !== "operativo" ? d.status : model?.brand}
        color={STATUS_COLOR[d.status]}
        selected={pendingSource === d.id}
        onPress={() => handleDeviceSingleTap(d.id)}
        onDoublePress={() => handleDeviceDoubleTap(d.id)}
      />
    );
  };

  const containerBox = (c: Container, draggable: boolean) => {
    const type = containerTypes.find((t) => t.id === c.typeId);
    const childDevices = devicesList.filter((d) => d.containerId === c.id);
    const isHover = hoverTarget?.kind === "container" && hoverTarget.id === c.id;
    return (
      <GroupBox
        key={c.id}
        x={draggable ? c.x : undefined}
        y={draggable ? c.y : undefined}
        onMove={draggable ? (x, y) => moveContainer(c.id, x, y) : undefined}
        onDragMove={draggable ? handleContainerDragMove : undefined}
        onDrop={draggable ? (x, y) => handleContainerDrop(c.id, x, y) : undefined}
        onDragCancel={draggable ? clearDrag : undefined}
        onDragStart={draggable ? closeObjectMenuOnDrag : undefined}
        icon={type?.icon ?? "server"}
        title={c.name}
        subtitle={type?.label}
        accentColor="#7C3AED"
        onEdit={() => setContainerForm({ visible: true, id: c.id })}
        onHeaderSingleTap={() => setObjectMenu({ type: "container", id: c.id })}
        onAdd={() => setDeviceForm({ visible: true, at: { x: c.x, y: c.y, buildingId: c.buildingId, containerId: c.id } })}
        addLabel="dispositivo"
        emptyLabel="Sin dispositivos — toca + para agregar"
        highlighted={isHover}
        highlightHint={`Suelta aquí para colocar dentro de "${c.name}"`}
        onMeasure={draggable ? trackBox(c.id) : undefined}
      >
        {childDevices.map((d) => deviceCard(d.id))}
      </GroupBox>
    );
  };

  const buildingBox = (b: Building) => {
    const childContainers = containersList.filter((c) => c.buildingId === b.id);
    const directDevices = devicesList.filter((d) => d.buildingId === b.id && !d.containerId);
    const hasContainersInside = childContainers.length > 0;
    const isHover = hoverTarget?.kind === "building" && hoverTarget.id === b.id;
    return (
      <GroupBox
        key={b.id}
        x={b.x}
        y={b.y}
        onMove={(x, y) => moveBuilding(b.id, x, y)}
        onDragStart={closeObjectMenuOnDrag}
        icon="building"
        title={b.name}
        subtitle="Edificio"
        accentColor="#1D4ED8"
        onEdit={() => setBuildingForm({ visible: true, id: b.id })}
        onHeaderSingleTap={() => setObjectMenu({ type: "building", id: b.id })}
        onAdd={() => setBuildingAddMenu({ visible: true, buildingId: b.id })}
        addLabel="agregar"
        emptyLabel="Vacío — toca + para agregar un contenedor o dispositivo"
        highlighted={isHover}
        highlightHint={
          isHover && hasContainersInside
            ? "Suelta aquí: elegirás el contenedor"
            : `Suelta aquí para colocar dentro de "${b.name}"`
        }
        onMeasure={trackBox(b.id)}
      >
        {childContainers.map((c) => containerBox(c, false))}
        {directDevices.map((d) => deviceCard(d.id))}
      </GroupBox>
    );
  };

  // ---- barra de ayuda contextual ----
  let helpText: string;
  if (navMode === "pan") {
    helpText = "Arrastra para recorrer el lienzo. Pulsa Editar para mover o modificar elementos.";
  } else if (connectMode) {
    helpText = pendingSource
      ? "Toca el dispositivo destino para crear la conexión…"
      : "Toca el dispositivo origen para empezar la conexión…";
  } else if (draggingKind && hoverTarget) {
    const targetLabel =
      hoverTarget.kind === "container"
        ? containers[hoverTarget.id]?.name ?? "el contenedor"
        : buildings[hoverTarget.id]?.name ?? "el edificio";
    helpText = `Suelta para colocar dentro de "${targetLabel}"…`;
  } else if (statusMessage) {
    helpText = statusMessage;
  } else if (pendingSource) {
    helpText = "Toca el dispositivo destino…";
  } else if (isEmptyCanvas) {
    helpText = "Empieza aquí: da doble tap en el lienzo para crear un edificio, un contenedor o un dispositivo.";
  } else {
    helpText = DEFAULT_HELP;
  }

  return (
    <View style={{ flex: 1, minHeight: 0, overflow: "hidden" }}>
      {/* ---- barra superior ---- */}
      <View style={styles.topBar}>
        <TouchableOpacity style={{ flex: 1, minWidth: 160 }} onPress={() => setDiagramSettings(true)}>
          <Text style={styles.diagramName} numberOfLines={1}>
            {diagram.name}
          </Text>
          <Text style={styles.diagramSub}>{diagram.address || "Toca para editar datos del diagrama"}</Text>
        </TouchableOpacity>
        <View style={[styles.statusBadge, { backgroundColor: STATUS_COLOR[diagram.operativeStatus] }]}>
          <Text style={styles.statusBadgeText}>{diagram.operativeStatus}</Text>
        </View>
        <TouchableOpacity
          style={[styles.connectBtn, connectMode && styles.connectBtnActive]}
          onPress={() => {
            setNavMode("edit");
            setConnectMode((v) => !v);
            setPendingSource(null);
          }}
        >
          <Text style={{ color: connectMode ? "#fff" : "#2563EB", fontWeight: "700", fontSize: 12 }}>
            {connectMode ? (pendingSource ? "Elige destino…" : "Elige origen…") : "Conectar"}
          </Text>
        </TouchableOpacity>
        <TouchableOpacity
          style={[styles.navModeBtn, navMode === "pan" && styles.navModeBtnActive]}
          onPress={() => {
            setNavMode((v) => (v === "edit" ? "pan" : "edit"));
            setConnectMode(false);
            setPendingSource(null);
            setObjectMenu(null);
            lastTap.current = null;
            clearDrag();
          }}
        >
          {navMode === "edit" ? <Hand size={16} color="#374151" /> : <MousePointer2 size={16} color="#fff" />}
          <Text style={[styles.navModeBtnText, navMode === "pan" && { color: "#fff" }]}>{navMode === "edit" ? "Mover" : "Editar"}</Text>
        </TouchableOpacity>
        {/* controles zoom sistema (cluster con divisores) */}
        <View style={styles.zoomCluster}>
          <TouchableOpacity accessibilityLabel="Acercar lienzo" style={styles.zoomBtn} onPress={handleZoomIn}>
            <ZoomIn size={15} color="#374151" />
          </TouchableOpacity>
          <View style={styles.zoomDivider} />
          <TouchableOpacity accessibilityLabel="Alejar lienzo" style={styles.zoomBtn} onPress={handleZoomOut}>
            <ZoomOut size={15} color="#374151" />
          </TouchableOpacity>
          <View style={styles.zoomDivider} />
          <TouchableOpacity accessibilityLabel="Restablecer zoom" style={styles.zoomBtn} onPress={handleZoomReset}>
            <RotateCcw size={14} color="#374151" />
          </TouchableOpacity>
        </View>
        <TouchableOpacity style={[styles.listBtn, sidebarOpen && { backgroundColor: "#F3F4F6" }]} onPress={() => setSidebarOpen((v) => !v)}>
          <Text style={styles.listBtnText}>Lista</Text>
        </TouchableOpacity>
        <TouchableOpacity style={styles.helpBtn} onPress={() => setShowGuide(true)}>
          <Text style={styles.helpBtnText}>?</Text>
        </TouchableOpacity>
      </View>

      <Text style={[styles.helpText, !!(draggingKind || statusMessage || connectMode) && styles.helpTextActive]} testID="canvas-help">
        {helpText}
      </Text>

      {/* ---- lienzo ---- */}
      <View testID="canvas-viewport" style={styles.viewport} onLayout={(e) => {
        viewSize.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
      }}>
      <ScrollView
          horizontal
          ref={hScrollRef}
          contentContainerStyle={{ width: CANVAS_W * zoomLevel }}
          onScroll={(e) => { scrollOffset.current.x = e.nativeEvent.contentOffset.x; handleCanvasScroll(); }}
          scrollEventThrottle={16}
        >
          <ScrollView
            ref={vScrollRef}
            contentContainerStyle={{ height: CANVAS_H * zoomLevel }}
            onScroll={(e) => { scrollOffset.current.y = e.nativeEvent.contentOffset.y; handleCanvasScroll(); }}
            scrollEventThrottle={16}
          >
          <View
            pointerEvents={navMode === "pan" ? "none" : "auto"}
            ref={canvasRef}
            style={[styles.canvas, { transform: [{ scale: zoomLevel }], transformOrigin: "0 0" }]}
            onStartShouldSetResponder={() => navMode !== "pan"}
            onResponderRelease={handleBackgroundPress}
          >
<ConnectionsLayer
              connections={Object.values(connections)}
              getDevicePos={getAnchorPos}
              width={CANVAS_W}
              height={CANVAS_H}
              canvasOrigin={canvasOrigin}
              zoom={zoomLevel}
              highlightNonce={focusHighlight?.nonce}
              onPressConnection={handlePressConnection}
              highlight={focusHighlight?.kind === "connection" ? focusHighlight.id : null}
            />

            {buildingsList.map((b) => buildingBox(b))}
            {topLevelContainers.map((c) => containerBox(c, true))}

{topLevelDevices.map((d) => {
              const model = deviceModels[d.modelId];
              const type = model ? getDeviceTypes(model.classificationId).find((t) => t.id === model.typeId) : undefined;
              return (
                <CanvasNode
                    key={d.id}
                    x={d.x}
                    y={d.y}
                    icon={deviceIcon(d.modelId)}
                    title={model?.name ?? "Dispositivo"}
                    subtitle={d.status !== "operativo" ? d.status : model?.brand}
                    color={STATUS_COLOR[d.status]}
                    selected={pendingSource === d.id}
                    onMove={(x, y) => moveDevice(d.id, x, y)}
                    onTap={() => handleDeviceSingleTap(d.id)}
                    onDoubleTap={() => handleDeviceDoubleTap(d.id)}
                    onDragMove={handleDeviceDragMove}
                    onDrop={(x, y) => handleDeviceDrop(d.id, x, y)}
                    onDragCancel={clearDrag}
                    onDragStart={closeObjectMenuOnDrag}
                  />
              );
            })}

            {focusHighlight && focusHighlight.kind !== "connection" && (() => {
              const a = focusAnchor(focusHighlight.kind, focusHighlight.id);
              if (!a) return null;
              return (
                <FocusRing
                  key={focusHighlight.nonce}
                  cx={a.x + 40}
                  cy={a.y + 30}
                  onDone={clearFocus}
                />
              );
            })()}
          </View>
        </ScrollView>
      </ScrollView>

      {navMode === "pan" && (
        <View testID="canvas-pan-surface" style={[StyleSheet.absoluteFill, { cursor: "grab", touchAction: "none" } as any]} {...panResponder.panHandlers} />
      )}
      {/* panel lateral profesional con buscador (a la derecha SOLO del lienzo) */}
      {sidebarOpen && (
        <RightCatalogOverlay
          buildings={buildings}
          containers={containers}
          devices={devices}
          connections={connections}
          deviceModels={deviceModels}
          containerTypes={containerTypes}
          deviceIcon={deviceIcon}
onSelect={(type, id) => focusOnCanvas(type, id)}
          onLocateConnection={(connId) => focusOnCanvas("connection", connId)}
          onClose={() => setSidebarOpen(false)}
        />
      )}
      </View>

      <AddMenu
        visible={menu.visible}
        x={menu.x}
        y={menu.y}
        onClose={() => setMenu((m) => ({ ...m, visible: false }))}
        onAddBuilding={() => {
          setMenu((m) => ({ ...m, visible: false }));
          setBuildingForm({ visible: true, at: { x: menu.x, y: menu.y } });
        }}
        onAddContainer={() => {
          setMenu((m) => ({ ...m, visible: false }));
          setContainerForm({ visible: true, at: { x: menu.x, y: menu.y } });
        }}
        onAddDevice={() => {
          setMenu((m) => ({ ...m, visible: false }));
          setDeviceForm({ visible: true, at: { x: menu.x, y: menu.y } });
        }}
      />

      <ActionSheetModal
        visible={buildingAddMenu.visible}
        title="Agregar en este edificio"
        onClose={() => setBuildingAddMenu({ visible: false })}
        actions={[
          {
            icon: "addContainer",
            label: "Agregar contenedor",
            onPress: () => setContainerForm({ visible: true, at: { x: 60, y: 60, buildingId: buildingAddMenu.buildingId } }),
          },
          {
            icon: "addDevice",
            label: "Agregar dispositivo",
            onPress: () => setDeviceForm({ visible: true, at: { x: 60, y: 60, buildingId: buildingAddMenu.buildingId } }),
          },
        ]}
      />

      {/* soltar un dispositivo dentro de un edificio que ya tiene contenedores:
          se deja elegir el contenedor o el edificio directo */}
      <ActionSheetModal
        visible={!!dropPrompt}
        title={
          dropPrompt
            ? `Colocar "${deviceLabel(dropPrompt.deviceId)}" dentro de "${buildings[dropPrompt.buildingId]?.name ?? "edificio"}"`
            : ""
        }
        onClose={() => {
          setDropPrompt(null);
          clearDrag();
        }}
        actions={[
          ...(containersList
            .filter((c) => c.buildingId === dropPrompt?.buildingId)
            .map((c) => ({
              icon: "addContainer" as const,
              label: `Dentro de "${c.name}"`,
              onPress: () => {
                if (dropPrompt) {
                  containDevice(dropPrompt.deviceId, { id: c.id, kind: "container" });
                }
                setDropPrompt(null);
                clearDrag();
              },
            }))
          ),
          {
            icon: "building",
            label: "Directo en el edificio",
            onPress: () => {
              if (dropPrompt) {
                containDevice(dropPrompt.deviceId, { id: dropPrompt.buildingId, kind: "building" });
              }
              setDropPrompt(null);
              clearDrag();
            },
          },
        ]}
      />

      {/* menú de acciones del objeto seleccionado (tap simple) */}
      <ActionSheetModal
        visible={!!objectMenu}
        title={objectMenuTitle}
        onClose={() => setObjectMenu(null)}
        actions={objectMenuActions}
      />

      {/* menú de conexiones del mismo par de dispositivos (varias sobre un mismo trazo) */}
      <ActionSheetModal
        visible={!!connectionMenu}
        title={connectionMenuData.title}
        onClose={() => setConnectionMenu(null)}
        actions={connectionMenuData.actions}
      />

      <BuildingForm
        visible={buildingForm.visible}
        buildingId={buildingForm.id}
        createAt={buildingForm.at}
        onClose={() => setBuildingForm({ visible: false })}
      />
      <ContainerForm
        visible={containerForm.visible}
        containerId={containerForm.id}
        createAt={containerForm.at}
        onClose={() => setContainerForm({ visible: false })}
      />
      <DeviceForm
        visible={deviceForm.visible}
        deviceId={deviceForm.id}
        createAt={deviceForm.at}
        onClose={() => setDeviceForm({ visible: false })}
        onIrCatalogo={onIrCatalogo}
      />
      <ConnectionForm
        visible={connectionForm.visible}
        connectionId={connectionForm.id}
        createBetween={connectionForm.between}
        onClose={() => setConnectionForm({ visible: false })}
      />
      <DeviceConnectionsModal
        visible={!!connectionsModal}
        deviceId={connectionsModal?.deviceId ?? null}
        onClose={() => setConnectionsModal(null)}
        onEditConnection={(connId) => {
          setConnectionsModal(null);
          setConnectionForm({ visible: true, id: connId });
        }}
      />
      <DiagramSettingsForm visible={diagramSettings} onClose={() => setDiagramSettings(false)} />

      <GuideOverlay visible={showGuide} onClose={() => { setShowGuide(false); dismissGuide(); }} />
    </View>
  );
}

const styles = StyleSheet.create({
  viewport: { flex: 1, minHeight: 0, position: "relative", overflow: "hidden", zIndex: 0 },
  topBar: {
    flexShrink: 0,
    flexWrap: "wrap",
    zIndex: 2,
    flexDirection: "row",
    alignItems: "center",
    paddingTop: Platform.OS === "web" ? 12 : 54,
    paddingBottom: 10,
    paddingHorizontal: 16,
    backgroundColor: "#fff",
    borderBottomWidth: 1,
    borderBottomColor: "#E5E7EB",
    gap: 10,
  },
  diagramName: { fontSize: 16, fontWeight: "700", color: "#111827" },
  diagramSub: { fontSize: 11, color: "#9CA3AF" },
  statusBadge: { paddingHorizontal: 10, paddingVertical: 5, borderRadius: 12 },
  statusBadgeText: { color: "#fff", fontSize: 11, fontWeight: "700", textTransform: "uppercase" },
  connectBtn: { borderWidth: 1.5, borderColor: "#2563EB", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  connectBtnActive: { backgroundColor: "#2563EB" },
  navModeBtn: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1.5, borderColor: "#9CA3AF", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  navModeBtnActive: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  navModeBtnText: { color: "#374151", fontWeight: "700", fontSize: 12 },
  zoomCluster: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1.5, borderColor: "#E5E7EB", borderRadius: 16, paddingHorizontal: 6, paddingVertical: 4 },
  zoomBtn: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  zoomDivider: { width: 1, height: 18, backgroundColor: "#E5E7EB" },
  listBtn: { borderWidth: 1.5, borderColor: "#9CA3AF", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  listBtnText: { color: "#374151", fontWeight: "700", fontSize: 12 },
  helpBtn: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: "#9CA3AF", alignItems: "center", justifyContent: "center" },
  helpBtnText: { color: "#6B7280", fontWeight: "800", fontSize: 15 },
  helpText: { flexShrink: 0, zIndex: 1, fontSize: 12, lineHeight: 18, color: "#475569", paddingHorizontal: 16, paddingVertical: 8, backgroundColor: "#F8FAFC", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
  helpTextActive: { color: "#2563EB", fontWeight: "600" },
  canvas: { width: CANVAS_W, height: CANVAS_H, backgroundColor: "#F3F4F6", userSelect: "none" } as any,
});
