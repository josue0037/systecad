import React, { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { View, Text, StyleSheet, ScrollView, TouchableOpacity, GestureResponderEvent, PanResponder, Platform, Modal, useWindowDimensions } from "react-native";
import type { ComparacionNodo, MarcaComparacion } from "@compuzells/core";
import { ZoomIn, ZoomOut, RotateCcw, Hand, MousePointer2, Undo2, Redo2, Maximize, Minimize2, ChevronRight } from "lucide-react-native";
import AddMenu from "../components/AddMenu";
import CanvasNode from "../components/CanvasNode";
import Draggable, { EscalaLienzo, BloqueoDesplazamiento } from "../components/Draggable";
import FichaDispositivo from "../components/FichaDispositivo";
import { useZoomGestos } from "../utils/useZoomGestos";
import NodeCard from "../components/NodeCard";
import GroupBox from "../components/GroupBox";
import ActionSheetModal from "../components/ActionSheetModal";
import BarraSeleccion from "../components/BarraSeleccion";
import ConfirmDialog from "../components/ConfirmDialog";
import TarjetaCable from "../components/TarjetaCable";
import LeyendaCables from "../components/LeyendaCables";
import { hallazgoOcupacion } from "../utils/ocupacion";
import { avisoPolaridad, colorDeCable } from "../utils/colorCable";
import { conductoresOcultos, idsDelCable } from "../utils/cablePar";
import { useHistorial } from "../store/historial";
import GuideOverlay from "../components/GuideOverlay";
import ConnectionsLayer, { ConnectionTerminalsLayer } from "../components/ConnectionsLayer";
import DeviceConnectionsModal from "../components/DeviceConnectionsModal";
import DetalleEquipo, { tituloDe, type Detalle, type ObjetoDetalle } from "../components/DetalleEquipo";
import Recomendaciones from "../components/Recomendaciones";
import PanelRecomendaciones from "../components/PanelRecomendaciones";
import { BarraGuia, BornesGuia, MarcasSinEnergia } from "../components/GuiaConexion";
import { numerar } from "../components/Recomendaciones";
import RotuloFijo from "../components/RotuloFijo";
import { nivelDetalle, ZOOM_CERCA } from "../utils/nivelDetalle";
import RightCatalogOverlay from "../components/RightCatalogOverlay";
import FocusRing from "../components/FocusRing";
import SalidasContenedor from "../components/SalidasContenedor";
import { VentanaSvg, ventanaSirve, ventanaVisible, type VentanaLienzo } from "../components/SvgLienzo";
import BuildingForm from "../forms/BuildingForm";
import ContainerForm from "../forms/ContainerForm";
import DeviceForm from "../forms/DeviceForm";
import ConnectionForm from "../forms/ConnectionForm";
import DiagramSettingsForm from "../forms/DiagramSettingsForm";
import { useDataStore } from "../store/dataStore";
import { useCatalogStore } from "../store/catalogStore";
import { useUiStore } from "../store/uiStore";
import { Building, Connection, Container, DeviceInstance, DeviceModel, ID, Marca } from "../types";
import { clavePuerto, conexionesActivas, unidadCable, marcaDePuerto, mensajeBloqueo, motivosPuerto, puertosNoDisponibles, situacionCable, textoMarca, unidadPuerto } from "../utils/estados";
import EditorMarca from "../components/EditorMarca";
import { calcularMagnitudes, recomendar, colorMedio, describirCable, estadoEquipos, estadoTopologia, medioCable, planoVista, validarConexion, validarCortocircuito, validarDiagrama, type FichaModelo, type PasoRecomendado, type Resultado, conductoresDeCable, entradaJackUnica, nombreDeConector, plugUnico, poloPrincipalDeJack } from '@compuzells/core';

const CANVAS_W = 2400;
const CANVAS_H = 2400;
/**
 * Zoom del lienzo: botones, pellizco y Ajustar comparten el mismo rango (web 10 %, app 30 %, hasta 300 %).
 * En la app nativa no se aleja tanto: el lienzo mide la vista entre el zoom, y las capas de
 * cables (Svg del tamaño del lienzo) se dibujan en un mapa de bits de ese tamaño. Al 10 % en
 * un teléfono eran varios de ~4000 × 7000 px (cientos de MB) y Android cerraba la app.
 */
const ZOOM_MIN = Platform.OS === "web" ? 0.1 : 0.3;
const ZOOM_MAX = 3;
/**
 * En web, dos ScrollView anidados (uno horizontal con otro vertical adentro)
 * hacen que el navegador pinte el ancho completo del lienzo como si fuera
 * visible: en teléfonos eso agota la memoria de video (rayas y trabones).
 * Un solo contenedor con desplazamiento en ambos ejes pinta solo lo que se ve.
 */
const SCROLL_UNICO = Platform.OS === "web";

const STATUS_COLOR: Record<string, string> = {
  operativo: "#16A34A",
  mantenimiento: "#D97706",
  falla: "#DC2626",
  retirado: "#6B7280",
};

type HoverTarget = { id: ID; kind: "building" | "container" } | null;

const DEFAULT_HELP =
  "Tap en un equipo: seleccionar · Mantén presionado y arrastra un equipo: moverlo · Tap en un borne: empezar cable · Mantén presionado un borne: ver datos · Doble tap: editar o crear";

/** Cuánto hay que dejar presionado el lienzo vacío para abrir el menú de agregar. */
const PRESION_LARGA_MS = 500;
/** Tras abrir el menú (o soltar el dedo), cuánto tiempo ignora toques. */
const MENU_BLOQUEO_MS = 400;
/** Dentro de un contenedor, su caja va en esta esquina y deja a la derecha sitio para los cables que salen. */
const ORIGEN_CONTENEDOR = 40;
const ANCHO_SALIDAS = 360;
/** En "ambos contenedores", espacio entre las dos cajas para que el cable corra entre ellas. */
const SEPARACION_AMBOS = 120;

/**
 * `conRecomendaciones`: el ! de recomendaciones ocupa el lugar del ? (la beta ya tiene su tutorial en el
 * encabezado). Sin él, el ? abre la guía propia del lienzo.
 * `onVerEjemplo`: botón Ver ejemplo en las recomendaciones cuando el lienzo está vacío.
 * `soloLectura`: lienzo de ejemplo. Se desplaza, se hace zoom y se tocan bornes y cables para ver sus datos,
 * pero nada se arrastra, conecta, agrega ni edita.
 * `contenedorId`: vista "dentro del contenedor". Solo se dibujan ese contenedor, sus equipos y los cables
 * entre ellos; los que van hacia afuera terminan en una etiqueta que llama a `onSalida`.
 * `ambosDe`: vista "ambos contenedores" de ese cable: el contenedor de cada extremo, uno sobre otro (primero
 * `contenedorId`, de donde se viene), con el cable resaltado. Un extremo fuera de contenedor se dibuja suelto.
 * `onAbrirContenedor`: si se da, cada contenedor lleva un botón Abrir.
 */
/** Colores de la comparación de versiones (los mismos de la leyenda). */
/** Lo que el marco de una marca corre la ficha: borde 3 + relleno 3, y arriba el espacio de la etiqueta (22). */
const MARCO_MARCA = { x: 6, y: 25 };
const PINTA_MARCA: Record<MarcaComparacion, { borde: string; fondo: string; texto: string }> = {
  agregado: { borde: "#15803D", fondo: "rgba(220,252,231,0.7)", texto: "Nuevo" },
  quitado: { borde: "#B91C1C", fondo: "rgba(254,226,226,0.7)", texto: "Se quita" },
  cambiado: { borde: "#B45309", fondo: "rgba(254,243,199,0.7)", texto: "Cambió" },
};

export default function CanvasScreen({ onIrCatalogo, onVerCompatibles, conRecomendaciones = false, soloLectura = false, contenedorId, ambosDe, cableInicial, focoInicial, onAbrirContenedor, onSalida, onVerEjemplo, pantallaCompleta = false, onPantallaCompleta, autor, extraDetalle, extraCable, marcas }: {
  /** Algo más que mostrar arriba de los Detalles de un equipo o caja (en la beta: reportes y observaciones del nodo compartido). */
  extraDetalle?: (objeto: ObjetoDetalle) => React.ReactNode;
  /** Lo mismo en la tarjeta del cable seleccionado (tipo "cable"; los dos conductores de un plug cuentan como uno). */
  extraCable?: (objeto: ObjetoDetalle) => React.ReactNode;
  /** Quién marca puertos y cables en campo (se guarda con la fecha). */
  autor?: string;
  /** Al comparar dos versiones: qué piezas se agregan, se quitan o cambian (se pintan en verde, rojo o ámbar). */
  marcas?: ComparacionNodo["marcas"];
  onIrCatalogo?: () => void; onVerCompatibles?: () => void; conRecomendaciones?: boolean; onVerEjemplo?: () => void; soloLectura?: boolean;
  contenedorId?: ID | null; ambosDe?: ID | null; cableInicial?: ID | null; onAbrirContenedor?: (id: ID) => void; onSalida?: (connectionId: ID) => void;
  /** Equipo que se centra y resalta al llegar (Volver al origen). */
  focoInicial?: ID | null;
  /** Sin barras: solo el lienzo, con Ajustar y Salir flotando arriba a la derecha. */
  pantallaCompleta?: boolean; onPantallaCompleta?: (activa: boolean) => void;
}) {
  const { width: windowWidth } = useWindowDimensions();
  const compact = windowWidth <= 600;
  const marcaDe = (pieza: "equipo" | "contenedor" | "edificio" | "cable", id: ID): MarcaComparacion | undefined => marcas?.[pieza]?.[id];
  // el "!" en escritorio es un panel junto al lienzo; entre 600 y 900 px flota encima sin velo
  const panelRecom = windowWidth > 600, panelAlLado = windowWidth > 900;
  const [showHelp, setShowHelp] = useState(false);
  // en el móvil las insignias de estado son un punto de color; al tocarlas se ve el texto completo
  const [estadosAbiertos, setEstadosAbiertos] = useState(false);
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
  const addConnection = useDataStore((s) => s.addConnection);
  const updateContainer = useDataStore((s) => s.updateContainer);
  const releaseDevice = useDataStore((s) => s.releaseDevice);
  const deleteDevice = useDataStore((s) => s.deleteDevice);
  const deleteConnection = useDataStore((s) => s.deleteConnection);
  const updateConnection = useDataStore((s) => s.updateConnection);
  const releaseContainer = useDataStore((s) => s.releaseContainer);

  const containerTypes = useCatalogStore((s) => s.containerTypes);
  const classifications = useCatalogStore((s) => s.classifications);
  const getDeviceTypes = useCatalogStore((s) => s.getDeviceTypes);
  const fichas = useCatalogStore((s) => s.fichas);
  const cableTypes = useCatalogStore((s) => s.cableTypes);
  const addCableType = useCatalogStore((s) => s.addCableType);

  const guideSeen = useUiStore((s) => s.guideSeen);
  const dismissGuide = useUiStore((s) => s.dismissGuide);

  // ---- menú de doble tap o presión larga (crear algo suelto en el lienzo) ----
  // bloqueadoHasta: el menú ignora toques hasta ese momento. En el teléfono, el
  // navegador manda un "clic" al soltar el dedo y caería sobre la primera
  // opción del menú, que se abre justo bajo el dedo.
  const [menu, setMenu] = useState<{ visible: boolean; x: number; y: number; canvasX: number; canvasY: number; bloqueadoHasta: number }>(
    { visible: false, x: 0, y: 0, canvasX: 0, canvasY: 0, bloqueadoHasta: 0 });
  const lastTap = useRef<{ time: number; x: number; y: number } | null>(null);
  const presion = useRef<{ timer: ReturnType<typeof setTimeout> | null; pageX: number; pageY: number; abrio: boolean } | null>(null);
  useEffect(() => () => { if (presion.current?.timer) clearTimeout(presion.current.timer); }, []);

  // ---- menú "+" de un edificio (contenedor o dispositivo dentro de él) ----
  const [buildingAddMenu, setBuildingAddMenu] = useState<{ visible: boolean; buildingId?: ID }>({ visible: false });

  // ---- modales de edición/creación ----
  const [buildingForm, setBuildingForm] = useState<{ visible: boolean; id?: ID; at?: { x: number; y: number } }>({ visible: false });
  const [containerForm, setContainerForm] = useState<{ visible: boolean; id?: ID; at?: { x: number; y: number; buildingId?: ID } }>({ visible: false });
  const [deviceForm, setDeviceForm] = useState<{ visible: boolean; id?: ID; at?: { x: number; y: number; buildingId?: ID; containerId?: ID } }>({ visible: false });
  const [connectionForm, setConnectionForm] = useState<{ visible: boolean; id?: ID; between?: { sourceDeviceId: ID; targetDeviceId: ID } }>({ visible: false });
  const [diagramSettings, setDiagramSettings] = useState(false);
  const [sidebarOpen, setSidebarOpen] = useState(false);
  // barra de herramientas deslizable en el teléfono: una pista a la derecha mientras haya botones ocultos
  const [barraHerr, setBarraHerr] = useState({ ancho: 0, contenido: 0, x: 0 });
  const hayMasHerramientas = barraHerr.contenido > barraHerr.ancho + barraHerr.x + 4;

  // ---- modo conectar dispositivos ----
  const [connectMode, setConnectMode] = useState(false);
  const [pendingSource, setPendingSource] = useState<ID | null>(null);
  const [pendingPort, setPendingPort] = useState<{ deviceId: ID; puerto: FichaModelo['puertos'][number] } | null>(null);
  const [borrarEquipo, setBorrarEquipo] = useState<ID | null>(null);
  const [cableSel, setCableSel] = useState<ID | null>(null);
  // el primer toque resalta el cable; el segundo, sobre el mismo cable, abre su tarjeta
  const [burbuja, setBurbuja] = useState(false);
  const [portInfo, setPortInfo] = useState<{ deviceId: ID; puerto: FichaModelo['puertos'][number] } | null>(null);
  const [validationBubble, setValidationBubble] = useState<Resultado | null>(null);
  // puerto marcado que bloqueó un cable nuevo: la burbuja ofrece quitarle la marca
  const [marcaBloqueo, setMarcaBloqueo] = useState<{ deviceId: ID; clave: string } | null>(null);
  const [portAnchors, setPortAnchors] = useState<Record<string, { x: number; y: number }>>({});
  const [nestedOrigins, setNestedOrigins] = useState<Record<ID, { x: number; y: number }>>({});
  const nestedRefs = useRef<Record<ID, View | null>>({});

  // ---- guía de bienvenida ----
  const [showGuide, setShowGuide] = useState(() => !conRecomendaciones && !guideSeen);

  // ---- arrastre con contención: tamaños medidos + objetivo resaltado ----
  const boxSizes = useRef<Record<ID, { width: number; height: number }>>({});
  const [hoverTarget, setHoverTarget] = useState<HoverTarget>(null);
  const [draggingKind, setDraggingKind] = useState<"device" | "container" | null>(null);
  const [dropPrompt, setDropPrompt] = useState<{ deviceId: ID; buildingId: ID } | null>(null);
  // Lo que se arrastra se mueve solo en pantalla y el store cambia al soltar. Los cables se dibujan
  // con el store, así que guardamos aquí cuánto lleva recorrido el objeto para que lo sigan en vivo.
  const [arrastre, setArrastre] = useState<{ kind: "device" | "container" | "building"; id: ID; dx: number; dy: number } | null>(null);
  const arrastrePendiente = useRef<typeof arrastre>(null);
  const arrastreCuadro = useRef<number | null>(null);

  // ---- menú de acciones de un objeto (sacar al lienzo / editar) ----
  const [objectMenu, setObjectMenu] = useState<{ type: "device" | "container" | "building"; id: ID } | null>(null);
  // hoja de solo lectura con los datos de un equipo o una caja (en el ejemplo, al tocarlos; en tu topología, con Detalles)
  const [recomendacionesAbiertas, setRecomendacionesAbiertas] = useState(false);
  const botonRecom = useRef<any>(null);
  // al cerrar el panel el foco regresa al "!" para seguir con el teclado
  const cerrarRecomendaciones = useCallback(() => {
    setRecomendacionesAbiertas(false);
    setTimeout(() => botonRecom.current?.focus?.(), 0);
  }, []);
  const [detalleDe, setDetalleDe] = useState<{ type: "device" | "container" | "building"; id: ID } | null>(null);
  // en escritorio Detalles y el "!" comparten el lado derecho: abrir uno cierra el otro
  const abrirDetalle = useCallback((d: { type: "device" | "container" | "building"; id: ID }) => {
    setDetalleDe(d);
    if (panelRecom) setRecomendacionesAbiertas(false);
  }, [panelRecom]);
  useEffect(() => { if (panelRecom && recomendacionesAbiertas) setDetalleDe(null); }, [panelRecom, recomendacionesAbiertas]);
  // con el panel de Detalles abierto, tocar otro equipo o caja cambia lo que muestra
  const seguirDetalle = (d: { type: "device" | "container" | "building"; id: ID }) => { if (panelRecom && detalleDe) setDetalleDe(d); };
  const enDetalle = (id: ID) => panelRecom && detalleDe?.type === "device" && detalleDe.id === id;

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
  const [pendingFocusId, setPendingFocusId] = useState<ID | null>(null);
  const [navMode, setNavMode] = useState<"edit" | "pan">("edit");
  // app nativa: mientras un objeto va levantado (presión larga) el lienzo no se desplaza
  const [desplazamientoBloqueado, setDesplazamientoBloqueado] = useState(false);
  const bloquearDesplazamiento = useCallback((b: boolean) => { if (Platform.OS !== "web") setDesplazamientoBloqueado(b); }, []);

  const zoomRef = useRef(zoomLevel);
  zoomRef.current = zoomLevel;
  // nivel de detalle: se decide cuando el zoom se queda quieto, para no cambiar de dibujo a media gesto
  const [nivel, setNivel] = useState(() => nivelDetalle(1, compact));
  useEffect(() => {
    const t = setTimeout(() => setNivel(nivelDetalle(zoomLevel, compact)), 160);
    return () => clearTimeout(t);
  }, [zoomLevel, compact]);
  const conFicha = nivel !== "lejos", simplificada = nivel === "medio";
  // punto del lienzo que debe quedar bajo el dedo o el cursor cuando el zoom termine de aplicarse
  const anclaZoom = useRef<{ cx: number; cy: number; px: number; py: number } | null>(null);
  /** Cambia el zoom dejando fijo `punto` del área visible (por omisión, su centro). */
  const zoomHacia = (nuevo: number, punto?: { x: number; y: number }) => {
    const actual = zoomRef.current;
    const z = Math.round(Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, nuevo)) * 1000) / 1000;
    if (z === actual) return;
    const p = punto ?? { x: viewSize.current.w / 2, y: viewSize.current.h / 2 };
    anclaZoom.current = { cx: (scrollOffset.current.x + p.x) / actual, cy: (scrollOffset.current.y + p.y) / actual, px: p.x, py: p.y };
    zoomRef.current = z;
    setZoomLevel(z);
  };
  // varios toques seguidos se juntan en un solo cambio: el lienzo se redibuja una vez
  const zoomBotones = useRef<{ destino: number; t: ReturnType<typeof setTimeout> | null }>({ destino: 1, t: null });
  const zoomPorBotones = (paso: number) => {
    const b = zoomBotones.current;
    if (!b.t) b.destino = zoomRef.current;
    b.destino = Math.min(ZOOM_MAX, Math.max(ZOOM_MIN, b.destino + paso));
    if (b.t) clearTimeout(b.t);
    b.t = setTimeout(() => { b.t = null; zoomHacia(b.destino); }, 120);
  };
  useEffect(() => () => { if (zoomBotones.current.t) clearTimeout(zoomBotones.current.t); }, []);
  const handleZoomIn = () => zoomPorBotones(0.2);
  const handleZoomOut = () => zoomPorBotones(-0.2);
  const handleZoomReset = () => zoomHacia(1);


  // ---- origen del lienzo en coordenadas de ventana (para los vértices) ----
  const [canvasOrigin, setCanvasOrigin] = useState({ x: 0, y: 0 });
  const canvasRef = useRef<View | null>(null);
  const guardarAncla = (deviceId: ID, id: string, punto: { x: number; y: number }) => setPortAnchors(actual => {
    const key = `${deviceId}:${id}`, anterior = actual[key];
    return anterior?.x === punto.x && anterior?.y === punto.y ? actual : { ...actual, [key]: punto };
  });
  const medirAnidados = useCallback(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    canvas.measureInWindow((cx, cy) => {
      for (const [id, card] of Object.entries(nestedRefs.current)) {
        card?.measureInWindow((x, y) => {
          const punto = { x: (x - cx) / zoomLevel, y: (y - cy) / zoomLevel };
          setNestedOrigins(actual => {
            const anterior = actual[id];
            return anterior?.x === punto.x && anterior?.y === punto.y ? actual : { ...actual, [id]: punto };
          });
        });
      }
    });
  }, [zoomLevel]);

  // ---- foco: clic en el panel lateral → centrar y resaltar en el lienzo ----
  const [focusHighlight, setFocusHighlight] = useState<
    { kind: "building" | "container" | "device" | "connection"; id: ID; nonce: number } | null
  >(null);
  const focusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const hScrollRef = useRef<ScrollView | null>(null);
  const vScrollRef = useRef<ScrollView | null>(null);
  /** Lleva el lienzo a (x, y). En web hay un solo ScrollView con los dos ejes; en nativo, uno por eje. */
  const desplazarA = (x: number, y: number, animated: boolean) => {
    if (SCROLL_UNICO) { vScrollRef.current?.scrollTo({ x, y, animated }); return; }
    hScrollRef.current?.scrollTo({ x, animated });
    vScrollRef.current?.scrollTo({ y, animated });
  };
  const viewSize = useRef({ w: 800, h: 600 });
  const [vista, setVista] = useState({ w: 800, h: 600 });
  const [medidas, setMedidas] = useState(0);
  const scrollOffset = useRef({ x: 0, y: 0 });
  const panStart = useRef({ x: 0, y: 0 });
  const panResponder = useRef(PanResponder.create({
    onStartShouldSetPanResponder: () => true,
    onPanResponderGrant: () => { panStart.current = { ...scrollOffset.current }; },
    onPanResponderMove: (_, gesture) => {
      desplazarA(Math.max(0, panStart.current.x - gesture.dx), Math.max(0, panStart.current.y - gesture.dy), false);
    },
  })).current;
  useEffect(() => {
    const ancla = anclaZoom.current;
    if (!ancla) return;
    anclaZoom.current = null;
    const x = Math.max(0, ancla.cx * zoomLevel - ancla.px), y = Math.max(0, ancla.cy * zoomLevel - ancla.py);
    scrollOffset.current = { x, y };
    desplazarA(x, y, false);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [zoomLevel]);
  // pellizco y Ctrl/⌘ + rueda: zoom solo del lienzo, no de toda la página
  const viewportRef = useRef<View | null>(null);
  const gestosZoom = useZoomGestos(viewportRef, (factor, punto) => zoomHacia(zoomRef.current * factor, punto));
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
  // App nativa: las capas Svg del lienzo se dibujan solo en la parte visible más un margen (ver SvgLienzo).
  const [ventanaSvg, setVentanaSvg] = useState<VentanaLienzo | null>(null);
  const ventanaRef = useRef<VentanaLienzo | null>(null);
  const medidaVentana = useRef({ zoom: 1, vista: { w: 800, h: 600 }, lienzo: { w: 800, h: 600 } });
  const revisarVentana = useCallback(() => {
    if (Platform.OS === "web") return;
    const { zoom, vista: v, lienzo: l } = medidaVentana.current;
    if (ventanaSirve(ventanaRef.current, scrollOffset.current, v, zoom, l)) return;
    ventanaRef.current = ventanaVisible(scrollOffset.current, v, zoom, l);
    setVentanaSvg(ventanaRef.current);
  }, []);
  const handleCanvasScroll = useCallback(() => {
    if (scrollLock.current) return;
    scrollLock.current = true;
    requestAnimationFrame(() => {
      scrollLock.current = false;
      measureCanvas();
      revisarVentana();
    });
  }, [measureCanvas, revisarVentana]);

  useEffect(() => {
    const t1 = setTimeout(measureCanvas, 80);
    const t2 = setTimeout(measureCanvas, 400);
    return () => {
      clearTimeout(t1);
      clearTimeout(t2);
    };
  }, [measureCanvas]);

  useEffect(() => {
    const t = setTimeout(medirAnidados, 60);
    return () => clearTimeout(t);
  }, [medirAnidados, devices, containers, buildings]);

  // ---- confirmación visual de acciones ----
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const statusTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const showStatus = useCallback((msg: string) => {
    if (statusTimer.current) clearTimeout(statusTimer.current);
    setStatusMessage(msg);
    statusTimer.current = setTimeout(() => setStatusMessage(null), 2800);
  }, []);

  // ---- deshacer / rehacer (botones y Ctrl+Z / Ctrl+Y / Ctrl+Shift+Z en web) ----
  const puedeDeshacer = useHistorial((h) => h.pasado.length > 0);
  const puedeRehacer = useHistorial((h) => h.futuro.length > 0);
  const deshacer = useCallback(() => {
    setPendingPort(null);
    setObjectMenu(null);
    if (useHistorial.getState().deshacer()) showStatus("Se deshizo el último cambio.");
  }, [showStatus]);
  const rehacer = useCallback(() => {
    setPendingPort(null);
    setObjectMenu(null);
    if (useHistorial.getState().rehacer()) showStatus("Se rehízo el cambio.");
  }, [showStatus]);
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const alTeclear = (e: KeyboardEvent) => {
      const destino = e.target as HTMLElement | null;
      if (destino && (destino.isContentEditable || ["INPUT", "TEXTAREA", "SELECT"].includes(destino.tagName))) return;
      if (!(e.ctrlKey || e.metaKey)) return;
      const tecla = e.key.toLowerCase();
      if (tecla === "z" && !e.shiftKey) { e.preventDefault(); deshacer(); }
      else if (tecla === "y" || (tecla === "z" && e.shiftKey)) { e.preventDefault(); rehacer(); }
    };
    document.addEventListener("keydown", alTeclear);
    return () => document.removeEventListener("keydown", alTeclear);
  }, [deshacer, rehacer]);

  // listas derivadas
  const buildingsList = Object.values(buildings);
  const containersList = Object.values(containers);
  const devicesList = Object.values(devices);
  const modelosCore = useMemo(() => Object.values(fichas), [fichas]);
  const equiposCore = useMemo(() => devicesList.filter(d => fichas[d.modelId]).map(d => ({
    id: d.id, modeloId: fichas[d.modelId].id, ajustes: d.ajustes,
  })), [devices, fichas]);
  // un cable marcado o de un equipo retirado sigue dibujado, pero el análisis lo trata como desconectado
  const conexionesCore = useMemo(() => conexionesActivas(connections, devices)
    .filter(c => fichas[devices[c.sourceDeviceId]?.modelId] && fichas[devices[c.targetDeviceId]?.modelId] && c.sourcePort && c.targetPort)
    .map(c => ({ id: c.id, desde: c.sourceDeviceId, puertoDesde: c.sourcePort!, hacia: c.targetDeviceId, puertoHacia: c.targetPort!, creadoEn: c.creadoEn })),
    [connections, devices, fichas]);
  // Entre dos jacks el cable se ve como uno solo: su conductor negativo no se dibuja aparte.
  const cablesVisibles = useMemo(() => {
    const ocultos = conductoresOcultos(connections, devices, fichas);
    return Object.values(connections).filter(c => !ocultos.has(c.id));
  }, [connections, devices, fichas]);
  const situacionDe = (c: Connection) => situacionCable(c, devices, fichas);
  /** Marca o desmarca un puerto (en un jack, los dos polos con una sola marca). */
  const marcarPuerto = (deviceId: ID, clave: string, marca: Marca | null) => {
    const d = devices[deviceId];
    if (!d) return;
    const siguiente = { ...(d.puertosEstado ?? {}) };
    if (marca) siguiente[clave] = marca; else delete siguiente[clave];
    updateDevice(deviceId, { puertosEstado: Object.keys(siguiente).length ? siguiente : undefined });
  };
  const resultados = useMemo(() => validarDiagrama(modelosCore, equiposCore, conexionesCore, {}), [modelosCore, equiposCore, conexionesCore]);
  // el ! cuenta lo pendiente en todo momento; con varios equipos del mismo modelo se numeran para distinguirlos
  const recomendaciones = useMemo(() => {
    if (!conRecomendaciones) return null;
    const vistos = new Map<string, number>();
    const total = new Map<string, number>();
    for (const e of equiposCore) total.set(e.modeloId, (total.get(e.modeloId) ?? 0) + 1);
    const nombrados = equiposCore.map(e => {
      const n = (vistos.get(e.modeloId) ?? 0) + 1;
      vistos.set(e.modeloId, n);
      const modelo = fichas[e.modeloId].modelo.replace(/\s*\(.*\)\s*/g, " ").trim();
      return { ...e, nombre: (total.get(e.modeloId) ?? 0) > 1 ? `${modelo} ${n}` : modelo };
    });
    return recomendar(modelosCore, nombrados, conexionesCore, { noDisponibles: puertosNoDisponibles(devices, fichas) });
  }, [conRecomendaciones, modelosCore, equiposCore, conexionesCore, fichas, devices]);
  // "Guíame en el lienzo": sigue el primer paso de conexión que falta y avanza solo al dibujar su cable
  const [guia, setGuia] = useState(false);
  const [simulacion, setSimulacion] = useState<PasoRecomendado | null>(null);
  // "Centrar" alterna entre el equipo del paso y el del otro lado
  const vistaGuia = useRef(0);
  const pasoGuia = useMemo(() => {
    if (!guia || !recomendaciones) return null;
    const conectar = numerar(recomendaciones.pasos.filter(p => p.fase === "conectar"), "conectar");
    const fila = conectar.find(([p]) => p.estado === "pendiente" || p.estado === "revisar");
    return fila ? { paso: fila[0], numero: fila[1] } : null;
  }, [guia, recomendaciones]);
  const magnitudesEnergia = useMemo(() => calcularMagnitudes(modelosCore, equiposCore, conexionesCore), [modelosCore, equiposCore, conexionesCore]);
  const estados = useMemo(() => estadoEquipos(modelosCore, equiposCore, conexionesCore), [modelosCore, equiposCore, conexionesCore]);
  const topologia = useMemo(() => estadoTopologia(modelosCore, equiposCore, conexionesCore), [modelosCore, equiposCore, conexionesCore]);
  // contenedores y equipos sueltos que se ven cuando no es el lienzo completo
  // en Ambos contenedores solo se ven los dos extremos del cable; lo demás de cada contenedor sale como etiqueta
  const { cajasVista, sueltosVista, extremosVista } = useMemo(() => {
    const cable = ambosDe ? connections[ambosDe] : undefined;
    if (!cable) return { cajasVista: contenedorId && containers[contenedorId] ? [containers[contenedorId]] : [], sueltosVista: [] as ID[], extremosVista: null };
    const extremos = [cable.sourceDeviceId, cable.targetDeviceId];
    if (contenedorId && devices[extremos[1]]?.containerId === contenedorId) extremos.reverse();
    const cajas: Container[] = [], sueltos: ID[] = [];
    for (const e of extremos) {
      const c = devices[e]?.containerId ? containers[devices[e].containerId!] : undefined;
      if (c) { if (!cajas.includes(c)) cajas.push(c); } else if (devices[e]) sueltos.push(e);
    }
    return { cajasVista: cajas, sueltosVista: sueltos, extremosVista: extremos };
  }, [ambosDe, contenedorId, connections, containers, devices]);
  const enContenedor = cajasVista.length + sueltosVista.length > 0;
  const dentro = (deviceId: ID) => enContenedor &&
    (extremosVista ? extremosVista.includes(deviceId) : cajasVista.some(c => c.id === devices[deviceId]?.containerId));
  // dentro de un contenedor se dibujan solo los cables entre sus equipos; los que salen van aparte
  const cablesDibujados = useMemo(() => enContenedor
    ? cablesVisibles.filter(c => dentro(c.sourceDeviceId) && dentro(c.targetDeviceId)) : cablesVisibles,
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [cablesVisibles, cajasVista, extremosVista, devices]);
  const salidas = useMemo(() => enContenedor
    ? cablesVisibles.filter(c => dentro(c.sourceDeviceId) !== dentro(c.targetDeviceId)) : [],
  // eslint-disable-next-line react-hooks/exhaustive-deps
  [cablesVisibles, cajasVista, extremosVista, devices]);
  const [cajaContenedor, setCajaContenedor] = useState({ w: 350, h: 240 });
  // al entrar a un contenedor se ve desde su esquina; al volver, el lienzo queda donde estaba
  const desplazamientoPrevio = useRef<{ x: number; y: number; zoom: number } | null>(null);
  useEffect(() => {
    setObjectMenu(null);
    setPendingPort(null);
    setBurbuja(false);
    setCableSel(contenedorId || ambosDe ? ambosDe ?? cableInicial ?? null : null);
    if (contenedorId || ambosDe) {
      // a zoom completo se ven puertos y cables, que es a lo que se entra
      if (!desplazamientoPrevio.current) desplazamientoPrevio.current = { ...scrollOffset.current, zoom: zoomLevel };
      setZoomLevel(1);
      setTimeout(() => desplazarA(0, 0, false), 0);
      // los equipos anidados se miden después de dibujarse: se espera un poco antes de centrar
      if (focoInicial) setTimeout(() => setPendingFocusId(focoInicial), 250);
    } else if (focoInicial) {
      // un equipo suelto en el lienzo (por ejemplo, desde Escala real): se centra en él
      setTimeout(() => setPendingFocusId(focoInicial), 250);
    } else if (desplazamientoPrevio.current) {
      const previo = desplazamientoPrevio.current;
      desplazamientoPrevio.current = null;
      setZoomLevel(previo.zoom);
      setTimeout(() => desplazarA(previo.x, previo.y, false), 50);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [contenedorId, ambosDe, cableInicial, focoInicial]);
  const topLevelContainers = containersList.filter((c) => !c.buildingId);
  const topLevelDevices = devicesList.filter((d) => !d.containerId && !d.buildingId);
  const isEmptyCanvas = buildingsList.length === 0 && containersList.length === 0 && devicesList.length === 0;

  const getPuerto = (deviceId: ID, id: string) => fichas[devices[deviceId]?.modelId]?.puertos.find(p => p.id === id);
  /** El color de su tipo, para "Por defecto" en la tarjeta del cable. */
  const colorPorDefecto = (id: ID) => {
    const k = connections[id];
    return colorDeCable({}, getPuerto(k.sourceDeviceId, k.sourcePort ?? ""), getPuerto(k.targetDeviceId, k.targetPort ?? ""));
  };
  /** Jack del equipo tocado que casa con el cable pendiente: plug → entrada única, o entrada → plug único. */
  const jackParaPendiente = (id: ID) => {
    const destino = fichas[devices[id]?.modelId];
    const origen = pendingPort ? fichas[devices[pendingPort.deviceId]?.modelId] : undefined;
    if (!pendingPort || !destino || !origen || pendingPort.deviceId === id) return undefined;
    if (nombreDeConector(origen, pendingPort.puerto) === pendingPort.puerto.id) return undefined; // no es un jack
    return pendingPort.puerto.sentido === 'salida' ? entradaJackUnica(destino) : plugUnico(destino);
  };

  /** Nombre de un puerto como lo ve el usuario («plug CD», «entrada CD», o su id corto). */
  const nombrePuerto = (deviceId: ID, portId?: string) => {
    const ficha = fichas[devices[deviceId]?.modelId];
    const puerto = ficha?.puertos.find(p => p.id === portId);
    return ficha && puerto ? nombreDeConector(ficha, puerto) : portId ?? '?';
  };

  const tocarPuerto = (deviceId: ID, tocado: FichaModelo['puertos'][number]) => {
    if (navMode === 'pan') return;
    if (soloLectura) {
      // en el ejemplo, tocar un borne resalta su cable; si no tiene cable (o ya está resaltado) muestra sus datos
      const f = fichas[devices[deviceId]?.modelId];
      const principal = f ? poloPrincipalDeJack(f, tocado) : tocado;
      const ids = new Set([tocado.id, principal.id]);
      const cable = cablesVisibles.find(c => (c.sourceDeviceId === deviceId && ids.has(c.sourcePort ?? "")) ||
        (c.targetDeviceId === deviceId && ids.has(c.targetPort ?? "")));
      if (cable && cable.id !== cableSel) { setObjectMenu(null); setBurbuja(false); setCableSel(cable.id); return; }
      setPortInfo({ deviceId, puerto: principal });
      return;
    }
    // El jack es un solo punto: da igual cuál de sus polos recibió el toque.
    const fichaTocada = fichas[devices[deviceId]?.modelId];
    // Con un plug en la mano, un toque que cae en otro puerto del equipo va a su única entrada CD:
    // un plug no entra en un RJ45, así que no tiene sentido marcarlo como error.
    const desviado = fichaTocada && nombreDeConector(fichaTocada, tocado) === tocado.id ? jackParaPendiente(deviceId) : undefined;
    const puerto = desviado ?? (fichaTocada ? poloPrincipalDeJack(fichaTocada, tocado) : tocado);
    // un puerto marcado en campo (No funciona o Deshabilitado) no admite cables nuevos
    const marca = marcaDePuerto(devices[deviceId], fichaTocada, puerto.id);
    if (marca) {
      setPendingPort(null);
      setMarcaBloqueo({ deviceId, clave: clavePuerto(fichaTocada, puerto.id) });
      setValidationBubble({ nivel: 'BLOQUEO', hallazgos: [{ nivel: 'BLOQUEO', codigo: 'PUERTO_MARCADO',
        mensaje: mensajeBloqueo(marca, `${deviceLabel(deviceId)}: ${fichaTocada ? nombreDeConector(fichaTocada, puerto) : puerto.id}`), sugerencia: '' }] });
      return;
    }
    if (!pendingPort) {
      // como en Tinkercad: tocar un borne empieza el cable; los datos del puerto van con pulsación larga
      setObjectMenu(null);
      const extremo = { deviceId, portId: puerto.id };
      const ocupado = hallazgoOcupacion(connections, devices, fichas, extremo, extremo);
      if (ocupado) {
        // un borne que ya no admite otro cable resalta el que tiene, como en el ejemplo
        const ids = new Set([tocado.id, puerto.id]);
        const cable = cablesVisibles.find(c => (c.sourceDeviceId === deviceId && ids.has(c.sourcePort ?? "")) ||
          (c.targetDeviceId === deviceId && ids.has(c.targetPort ?? "")));
        if (cable) { setBurbuja(cable.id === cableSel); setCableSel(cable.id); return; }
        setValidationBubble({ nivel: 'BLOQUEO', hallazgos: [ocupado] });
        return;
      }
      setPendingPort({ deviceId, puerto });
      return;
    }
    if (pendingPort.deviceId === deviceId && pendingPort.puerto.id === puerto.id) { setPendingPort(null); return; }
    if (pendingPort.deviceId === deviceId) { setPendingPort({ deviceId, puerto }); return; }
    const a = fichas[devices[pendingPort.deviceId]?.modelId], b = fichas[devices[deviceId]?.modelId];
    if (!a || !b) return;
    // Un jack recibe un solo cable con plug: ese cable lleva + y −, así que se crean juntos.
    const origenId = pendingPort.deviceId;
    const conductores = conductoresDeCable({ ficha: a, puerto: pendingPort.puerto }, { ficha: b, puerto });
    const terminar = () => { setPendingPort(null); setConnectMode(false); };
    for (const [pa, pb] of conductores) {
      const ocupado = hallazgoOcupacion(connections, devices, fichas,
        { deviceId: origenId, portId: pa.id }, { deviceId, portId: pb.id });
      if (ocupado) { terminar(); setValidationBubble({ nivel: 'BLOQUEO', hallazgos: [ocupado] }); return; }
    }
    // Cada cable entre baterías puede verse bien solo; juntos pueden cerrar un lazo en corto.
    const corto = validarCortocircuito(modelosCore, equiposCore, conexionesCore, ...conductores.map(([pa, pb], i) =>
      ({ id: `nuevo-${i}`, desde: origenId, puertoDesde: pa.id, hacia: deviceId, puertoHacia: pb.id })));
    if (corto) { terminar(); setValidationBubble({ nivel: 'BLOQUEO', hallazgos: [corto] }); return; }
    const revisados = conductores.map(([pa, pb]) => validarConexion(
      { modelo: a, puerto: pa, equipoId: origenId, ajustes: devices[origenId]?.ajustes },
      { modelo: b, puerto: pb, equipoId: deviceId, ajustes: devices[deviceId]?.ajustes }));
    terminar();
    const bloqueado = revisados.find(r => r.nivel === 'BLOQUEO');
    if (bloqueado) { setValidationBubble(bloqueado); return; }
    const nuevas = conductores.map(([pa, pb]) => {
      const medio = medioCable(pa, pb);
      const etiqueta = { cd: 'CD', ca: 'CA', utp: 'UTP', fibra: 'Fibra', rf: 'RF' }[medio];
      const cableTypeId = cableTypes.find(item => item.label.toLowerCase() === etiqueta.toLowerCase())?.id ?? addCableType(etiqueta).id;
      return addConnection({ sourceDeviceId: origenId, sourcePort: pa.id, targetDeviceId: deviceId, targetPort: pb.id,
        cableTypeId, color: colorMedio(medio, pa.polaridad ?? pb.polaridad) });
    });
    // Los dos conductores suelen repetir el mismo aviso: se muestra una sola vez.
    const vistos = new Set<string>();
    const avisos = revisados.flatMap(r => r.hallazgos).filter(h => !vistos.has(h.mensaje) && vistos.add(h.mensaje));
    if (avisos.length) setValidationBubble({ nivel: 'AVISO', hallazgos: avisos });
    setRecienCreada(nuevas[0].id);
  };

  // Al terminar un cable, anticipar si el equipo queda sin alimentación PoE (QA-06) o si la serie de paneles rebasa el Voc:
  // la regla necesita el diagrama completo, así que se mira en el siguiente cálculo.
  const [recienCreada, setRecienCreada] = useState<ID | null>(null);
  useEffect(() => {
    if (!recienCreada) return;
    const poe = resultados.get(recienCreada)?.hallazgos.filter(h => h.codigo.startsWith('POE_') || h.codigo === 'VOC_EXCEDIDO') ?? [];
    setRecienCreada(null);
    if (!poe.length) return;
    setValidationBubble(prev => {
      const hallazgos = [...(prev?.hallazgos ?? []), ...poe];
      return { nivel: hallazgos.some(h => h.nivel === 'BLOQUEO') ? 'BLOQUEO' : 'AVISO', hallazgos };
    });
  }, [recienCreada, resultados]);

  const aLienzo = (pageX: number, pageY: number) => ({ x: (pageX - canvasOrigin.x) / zoomLevel, y: (pageY - canvasOrigin.y) / zoomLevel });

  const soltarPresion = () => {
    const p = presion.current;
    presion.current = null;
    if (p?.timer) clearTimeout(p.timer);
    return p;
  };

  // dejar presionado el lienzo vacío abre el mismo menú que el doble tap
  const inicioPresion = (evt: GestureResponderEvent) => {
    soltarPresion();
    if (soloLectura || enContenedor || navMode === "pan" || (evt.nativeEvent.touches?.length ?? 0) > 1) return;
    const { pageX, pageY } = evt.nativeEvent;
    const p: NonNullable<typeof presion.current> = { timer: null, pageX, pageY, abrio: false };
    p.timer = setTimeout(() => {
      p.timer = null;
      p.abrio = true;
      lastTap.current = null;
      const { x, y } = aLienzo(pageX, pageY);
      // el dedo sigue abajo: el menú no acepta toques hasta que lo suelte
      setMenu({ visible: true, x: pageX, y: pageY, canvasX: x, canvasY: y, bloqueadoHasta: Date.now() + 10000 });
    }, PRESION_LARGA_MS);
    presion.current = p;
  };

  const moverPresion = (evt: GestureResponderEvent) => {
    const p = presion.current;
    if (!p?.timer) return;
    const { pageX, pageY } = evt.nativeEvent;
    if (Math.hypot(pageX - p.pageX, pageY - p.pageY) > 10 || (evt.nativeEvent.touches?.length ?? 0) > 1) soltarPresion();
  };

  /** El gesto terminó sin tap (scroll o pellizco): si ya abrió el menú, se desbloquea. */
  const cortarPresion = () => {
    if (soltarPresion()?.abrio) setMenu((m) => ({ ...m, bloqueadoHasta: Date.now() + MENU_BLOQUEO_MS }));
  };

  const buscarCable = useRef<((p: { x: number; y: number }, preferido?: string | null) => string | null) | null>(null);
  const handleBackgroundPress = (evt: GestureResponderEvent) => {
    if (soltarPresion()?.abrio) {
      setMenu((m) => ({ ...m, bloqueadoHasta: Date.now() + MENU_BLOQUEO_MS }));
      return;
    }
    if (navMode === "pan") return;
    const { pageX, pageY } = evt.nativeEvent;
    const locationX = (pageX - canvasOrigin.x) / zoomLevel;
    const locationY = (pageY - canvasOrigin.y) / zoomLevel;
    // En el ejemplo el toque cruza los edificios, y con un cable resaltado cruza el velo: si cae sobre un cable, es ese cable.
    const cable = buscarCable.current?.({ x: locationX, y: locationY }, cableSel);
    if (cable) { handlePressConnection(cable); return; }
    // tocar el lienzo vacío quita la selección y cancela un cable a medio hacer
    setObjectMenu(null);
    setPendingPort(null);
    setCableSel(null);
    // dentro de un contenedor se agrega con su botón +: lo creado afuera no se vería
    if (soloLectura || enContenedor) return;
    const now = Date.now();
    if (
      lastTap.current &&
      now - lastTap.current.time < 300 &&
      Math.hypot(locationX - lastTap.current.x, locationY - lastTap.current.y) < 30
    ) {
      setMenu({ visible: true, x: pageX, y: pageY, canvasX: locationX, canvasY: locationY, bloqueadoHasta: now + MENU_BLOQUEO_MS });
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
    if (soloLectura) { setCableSel(null); abrirDetalle({ type: "device", id }); return; }
    if (connectMode) {
      connectTapDevice(id);
      return;
    }
    // Con un plug en la mano basta tocar el equipo: si solo tiene una entrada CD, ahí entra.
    const jack = jackParaPendiente(id);
    if (jack) { tocarPuerto(id, jack); return; }
    // un tap selecciona el equipo y muestra su barra flotante (no bloquea el lienzo)
    setPendingPort(null);
    setObjectMenu({ type: "device", id });
    seguirDetalle({ type: "device", id });
  };

  const handleDeviceDoubleTap = (id: ID) => {
    if (soloLectura) return;
    if (connectMode) {
      connectTapDevice(id);
      return;
    }
    setDeviceForm({ visible: true, id });
  };

  /** Rótulo de tamaño fijo de un equipo al alejar: marca y modelo, y su estado si no está operativo. */
  const rotuloDe = (id: ID) => ({ texto: deviceLabel(id), detalle: devices[id] && devices[id].status !== "operativo" ? devices[id].status : undefined });
  const rotuloTarjeta = (id: ID, modelId: ID) => zoomLevel < ZOOM_CERCA
    ? <RotuloFijo {...rotuloDe(id)} zoom={zoomLevel} ancho={tamanoCompacto(modelId).width ?? 108} testID={`rotulo-${id}`} /> : null;
  const deviceLabel = (id: ID) => {
    const d = devices[id];
    const m = d ? deviceModels[d.modelId] : undefined;
    // marca y modelo; la descripción larga del proveedor no cabe en burbujas ni diálogos
    return m?.model ? `${m.brand ?? ""} ${m.model}`.trim() : m?.name ?? "Dispositivo";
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

  // tocar un cable lo resalta con sus dos equipos; tocarlo otra vez muestra de dónde a dónde va (QA-03)
  const handlePressConnection = (id: ID) => {
    setObjectMenu(null);
    setPendingPort(null);
    setBurbuja(cableSel === id);
    setCableSel(id);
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

  const detalle: Detalle | null = (() => {
    if (!detalleDe) return null;
    if (detalleDe.type === "device") {
      const equipo = devices[detalleDe.id];
      if (!equipo) return null;
      return { tipo: "equipo", equipo, modelo: deviceModels[equipo.modelId], ficha: fichas[equipo.modelId],
        cables: cablesVisibles.filter(c => c.sourceDeviceId === equipo.id || c.targetDeviceId === equipo.id).length,
        cablesMarcados: cablesVisibles.filter(c => c.estado && (c.sourceDeviceId === equipo.id || c.targetDeviceId === equipo.id)).length };
    }
    const esEdificio = detalleDe.type === "building";
    const caja = esEdificio ? buildings[detalleDe.id] : containers[detalleDe.id];
    if (!caja) return null;
    const nombreEquipo = (d: { modelId: ID }) => deviceModels[d.modelId]?.name ?? fichas[d.modelId]?.modelo ?? "Equipo";
    const dentro = esEdificio
      ? [...containersList.filter(c => c.buildingId === caja.id).map(c => c.name),
        ...devicesList.filter(d => d.buildingId === caja.id && !d.containerId).map(nombreEquipo)]
      : devicesList.filter(d => d.containerId === caja.id).map(nombreEquipo);
    return { tipo: "caja", caja, esEdificio, dentro,
      tipoCaja: esEdificio ? "Edificio" : containerTypes.find(t => t.id === (caja as Container).typeId)?.label };
  })();

  const cerrarDetalle = useCallback(() => setDetalleDe(null), []);
  const detalleProps = {
    detalle, onClose: cerrarDetalle,
    extra: extraDetalle && detalle && detalleDe ? extraDetalle({
      tipo: detalleDe.type === "device" ? "equipo" : detalleDe.type === "building" ? "edificio" : "contenedor",
      id: detalleDe.id, nombre: tituloDe(detalle) }) : undefined,
    onConexiones: detalleDe?.type === "device" ? () => { setConnectionsModal({ deviceId: detalleDe.id }); setDetalleDe(null); } : undefined,
    onAbrir: detalleDe?.type === "container" && onAbrirContenedor && !enContenedor
      ? () => { onAbrirContenedor(detalleDe.id); setDetalleDe(null); } : undefined,
    autor,
    // el técnico decide el estado del equipo; se guarda cuándo, quién y por qué
    onEstado: soloLectura || detalleDe?.type !== "device" ? undefined : (status: DeviceInstance["status"], motivo?: string) => {
      const previo = devices[detalleDe.id];
      // mismo estado: solo se escribe el motivo del último cambio
      const estadoCambio = previo?.status === status && previo.estadoCambio ? { ...previo.estadoCambio, motivo }
        : { fecha: new Date().toISOString(), ...(autor ? { autor } : {}), ...(motivo ? { motivo } : {}) };
      if (!estadoCambio.motivo) delete estadoCambio.motivo;
      updateDevice(detalleDe.id, { status, estadoCambio });
    },
    onMarcarPuerto: soloLectura || detalleDe?.type !== "device" ? undefined : (clave: string, m: Marca | null) => marcarPuerto(detalleDe.id, clave, m),
  };

  const objectMenuActions = objectMenu
    ? [
        ...(objectMenu.type === "device"
          ? [
              {
                icon: "connections" as const,
                label: `Conexiones (${cablesVisibles.filter(
                  (c) => c.sourceDeviceId === objectMenu.id || c.targetDeviceId === objectMenu.id
                ).length})`,
                onPress: () => setConnectionsModal({ deviceId: objectMenu.id }),
              },
              { icon: "info" as const, label: "Detalles", onPress: () => { abrirDetalle({ type: "device", id: objectMenu.id }); setObjectMenu(null); } },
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
        ...(objectMenu.type === "device"
          ? [{ icon: "delete" as const, label: "Eliminar", peligro: true, onPress: () => setBorrarEquipo(objectMenu.id) }]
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
    const antes = boxSizes.current[id];
    boxSizes.current[id] = { width: w, height: h };
    // el tamaño del lienzo depende de lo que miden las cajas: se recalcula solo si cambió de verdad
    if (!antes || Math.abs(antes.width - w) > 8 || Math.abs(antes.height - h) > 8) setMedidas(n => n + 1);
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
  /** Solo repinta el lienzo cuando el arrastre entra o sale de una caja, no en cada movimiento del dedo. */
  const cambiarHover = (nuevo: HoverTarget) => setHoverTarget(prev =>
    prev?.id === nuevo?.id && prev?.kind === nuevo?.kind ? prev : nuevo);
  const handleDeviceDragMove = (x: number, y: number) => {
    setDraggingKind("device");
    cambiarHover(findDropTarget(x, y, "any"));
  };

  const handleContainerDragMove = (x: number, y: number) => {
    setDraggingKind("container");
    cambiarHover(findDropTarget(x, y, "building"));
  };

  const clearDrag = () => {
    setDraggingKind(null);
    setHoverTarget(null);
  };

  /** Posición viva del objeto arrastrado: a lo más un repintado de cables por cuadro. */
  const moverEnVivo = (kind: "device" | "container" | "building", id: ID, base: { x: number; y: number }, x: number, y: number) => {
    arrastrePendiente.current = { kind, id, dx: x - base.x, dy: y - base.y };
    if (arrastreCuadro.current !== null) return;
    // en el teléfono repintar todo el lienzo en cada cuadro lo traba con muchos equipos: los cables
    // se ponen al día cada 50 ms y el equipo sigue al dedo sin esperar (va en su propia animación)
    if (Platform.OS !== "web") {
      arrastreCuadro.current = setTimeout(() => {
        arrastreCuadro.current = null;
        setArrastre(arrastrePendiente.current);
      }, 50) as unknown as number;
      return;
    }
    arrastreCuadro.current = requestAnimationFrame(() => {
      arrastreCuadro.current = null;
      setArrastre(arrastrePendiente.current);
    });
  };
  /** Termina el seguimiento en vivo. Con `final` (se soltó), los equipos de adentro de una caja o un
   *  edificio quedan ya en su lugar nuevo, sin esperar a que se vuelvan a medir. */
  const terminarEnVivo = (final?: { kind: "container" | "building"; id: ID; dx: number; dy: number }) => {
    if (arrastreCuadro.current !== null) {
      if (Platform.OS !== "web") clearTimeout(arrastreCuadro.current); else cancelAnimationFrame(arrastreCuadro.current);
    }
    arrastreCuadro.current = null;
    arrastrePendiente.current = null;
    setArrastre(null);
    if (!final || (!final.dx && !final.dy)) return;
    const mueve = new Set(devicesList.filter(d => dentroDe(d, final)).map(d => d.id));
    if (mueve.size) setNestedOrigins(actual => {
      const nuevo = { ...actual };
      for (const id of mueve) if (nuevo[id]) nuevo[id] = { x: nuevo[id].x + final.dx, y: nuevo[id].y + final.dy };
      return nuevo;
    });
  };
  useEffect(() => () => { if (arrastreCuadro.current === null) return; if (Platform.OS !== "web") clearTimeout(arrastreCuadro.current); else cancelAnimationFrame(arrastreCuadro.current); }, []);
  /** ¿El equipo va dentro (directo o por su caja) del contenedor o edificio indicado? */
  const dentroDe = (d: DeviceInstance, caja: { kind: "device" | "container" | "building"; id: ID }) => {
    if (caja.kind === "device") return d.id === caja.id && !d.containerId && !d.buildingId;
    if (caja.kind === "container") return d.containerId === caja.id;
    return d.buildingId === caja.id || (!!d.containerId && containers[d.containerId]?.buildingId === caja.id);
  };
  /** Suma a una posición guardada lo que lleva recorrido el arrastre, si el equipo va en lo arrastrado. */
  const enVivo = (deviceId: ID, p: { x: number; y: number } | null | undefined) => {
    const d = devices[deviceId];
    if (!p || !arrastre || !d || !dentroDe(d, arrastre)) return p ?? null;
    return { x: p.x + arrastre.dx, y: p.y + arrastre.dy };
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
  /** Punto del lienzo donde llega un cable al puerto de una ficha dibujada. */
  const anclaPuerto = (deviceId: ID, puertoId: string) => {
    if (!conFicha || !fichas[devices[deviceId]?.modelId]) return null;
    const local = portAnchors[`${deviceId}:${puertoId}`];
    const d = devices[deviceId];
    const pos = d?.containerId || d?.buildingId ? enVivo(deviceId, nestedOrigins[deviceId]) : getAnchorPos(deviceId);
    return local && pos ? { x: pos.x + local.x, y: pos.y + local.y } : null;
  };

  // El lienzo mide lo que ocupa el dibujo más un margen para seguir agregando, y al menos lo que se ve.
  // Antes medía 2400 × 2400 fijo: en teléfonos esa superficie agotaba la memoria de video.
  // Crece si hay objetos lejos; si no, no se podría desplazar hasta ellos (QA-04).
  const lienzo = useMemo(() => {
    const margen = soloLectura ? 40 : 600; // solo para ver: no hace falta espacio para agregar
    const cajas = enContenedor ? [{ x: ORIGEN_CONTENEDOR, y: ORIGEN_CONTENEDOR, w: cajaContenedor.w + ANCHO_SALIDAS, h: cajaContenedor.h + 40 * salidas.length }] : [
      ...Object.values(buildings).map(b => ({ x: b.x, y: b.y, w: boxSizes.current[b.id]?.width ?? 400, h: boxSizes.current[b.id]?.height ?? 300 })),
      ...Object.values(containers).filter(c => !c.buildingId).map(c => ({ x: c.x, y: c.y, w: boxSizes.current[c.id]?.width ?? 350, h: boxSizes.current[c.id]?.height ?? 240 })),
      ...Object.values(devices).filter(d => !d.buildingId && !d.containerId).map(d => {
        const plano = fichas[d.modelId] ? planoVista(fichas[d.modelId]) : null;
        return { x: d.x, y: d.y, w: (plano?.ancho ?? 300) + 20, h: (plano?.alto ?? 180) + 60 };
      }),
    ];
    return {
      w: Math.ceil(Math.max(vista.w / zoomLevel, CANVAS_W / 2, ...cajas.map(o => o.x + o.w + margen))),
      h: Math.ceil(Math.max(vista.h / zoomLevel, CANVAS_H / 2, ...cajas.map(o => o.y + o.h + margen))),
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [devices, containers, buildings, fichas, vista, zoomLevel, medidas, soloLectura, enContenedor, cajaContenedor, salidas.length]);

  useEffect(() => {
    if (Platform.OS === "web") return;
    medidaVentana.current = { zoom: zoomLevel, vista, lienzo };
    ventanaRef.current = null; // cambió el zoom, la pantalla o el lienzo: se vuelve a medir
    revisarVentana();
  }, [zoomLevel, vista, lienzo, revisarVentana]);

  const getAnchorPos = (deviceId: ID) => enVivo(deviceId, anclaGuardada(deviceId));
  const anclaGuardada = (deviceId: ID) => {
    const d = devices[deviceId];
    if (!d) return null;
    if (enContenedor) return dentro(deviceId) ? nestedOrigins[deviceId] ?? { x: ORIGEN_CONTENEDOR, y: ORIGEN_CONTENEDOR } : null;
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

  // la guía lleva la vista al equipo de cada paso nuevo; la simulación, al equipo que se quita
  const equipoGuia = pasoGuia?.paso.equipos[0];
  useEffect(() => {
    if (guia && equipoGuia && devices[equipoGuia]) { focusOnCanvas("device", equipoGuia); vistaGuia.current = 1; }
  }, [guia, pasoGuia?.paso.id]);
  useEffect(() => {
    if (simulacion && devices[simulacion.equipos[0]]) focusOnCanvas("device", simulacion.equipos[0]);
  }, [simulacion?.id]);
  // en el teléfono no caben los dos equipos: al tocar un borne del paso, la vista salta al otro lado
  const destinoGuia = pasoGuia?.paso.destinos?.[0]?.equipo;
  useEffect(() => {
    if (!compact || !guia || !pendingPort || !destinoGuia) return;
    if (pasoGuia?.paso.puertos?.some(b => b.equipo === pendingPort.deviceId && b.puerto === pendingPort.puerto.id)) {
      focusOnCanvas("device", destinoGuia);
      vistaGuia.current = 0;
    }
  }, [pendingPort]);
  const centrarGuia = () => {
    if (!pasoGuia) return;
    const lados = [pasoGuia.paso.equipos[0], destinoGuia].filter((id): id is string => !!id && !!devices[id]);
    if (!lados.length) return;
    focusOnCanvas("device", lados[vistaGuia.current % lados.length]);
    vistaGuia.current += 1;
  };
  const posicionEquipo = (id: ID) => {
    const d = devices[id];
    return d?.containerId || d?.buildingId ? nestedOrigins[id] ?? null : getAnchorPos(id);
  };
  const empezarGuia = () => { setSimulacion(null); setGuia(true); };
  const simular = (paso: PasoRecomendado) => { setGuia(false); setSimulacion(paso); };

  const focusOnCanvas = (kind: "building" | "container" | "device" | "connection", id: ID) => {
    let anchor: { x: number; y: number } | null = null;
    if (kind === "connection") {
      const c = connections[id];
      if (c) {
        // punto medio entre los puertos reales; se resta el desplazamiento que suma el encuadre de abajo
        const a = (c.sourcePort ? anclaPuerto(c.sourceDeviceId, c.sourcePort) : null) ?? getAnchorPos(c.sourceDeviceId);
        const b = (c.targetPort ? anclaPuerto(c.targetDeviceId, c.targetPort) : null) ?? getAnchorPos(c.targetDeviceId);
        if (a && b) anchor = { x: (a.x + b.x) / 2 - 40, y: (a.y + b.y) / 2 + 40 };
      }
    } else {
      anchor = focusAnchor(kind, id);
    }
    if (!anchor) return;
    const vw = viewSize.current.w;
    setSidebarOpen(false);
    const vh = viewSize.current.h;
    // centrar el equipo completo (QA-04): una vista dibujada mide cientos de px, no la tarjeta de 80 × 60
    const plano = kind === "device" && conFicha ? (() => {
      const f = fichas[devices[id]?.modelId];
      return f ? planoVista(f) : null;
    })() : null;
    const medio = plano ? { x: plano.ancho / 2, y: (plano.alto + 30) / 2 } : { x: 40, y: 30 };
    // sin tope superior propio: un equipo puede estar más allá de CANVAS_W/H y el ScrollView ya limita al contenido real
    const tx = Math.max(0, (anchor.x + medio.x) * zoomLevel - vw / 2);
    const ty = Math.max(0, (anchor.y + medio.y) * zoomLevel - vh / 2);
    desplazarA(tx, ty, true);
    if (focusTimer.current) clearTimeout(focusTimer.current);
    setFocusHighlight({ kind, id, nonce: Date.now() });
    focusTimer.current = setTimeout(() => setFocusHighlight(null), 2800);
  };

  // en Ambos contenedores el cable puede quedar lejos de la esquina: se centra cuando ya se midieron los puertos
  useEffect(() => {
    if (!ambosDe) return;
    const timer = setTimeout(() => focusOnCanvas("connection", ambosDe), 400);
    return () => clearTimeout(timer);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ambosDe]);

  const ajustarTodaTopologia = () => {
    const puntos = enContenedor ? [{ x: ORIGEN_CONTENEDOR, y: ORIGEN_CONTENEDOR, w: cajaContenedor.w + ANCHO_SALIDAS, h: cajaContenedor.h }] : [
      ...buildingsList.map(b => ({ x: b.x, y: b.y, w: boxSizes.current[b.id]?.width ?? 400, h: boxSizes.current[b.id]?.height ?? 300 })),
      ...topLevelContainers.map(c => ({ x: c.x, y: c.y, w: boxSizes.current[c.id]?.width ?? 350, h: boxSizes.current[c.id]?.height ?? 240 })),
      ...topLevelDevices.map(d => {
        const plano = fichas[d.modelId] ? planoVista(fichas[d.modelId]) : null;
        return { x: d.x, y: d.y, w: plano?.ancho ?? 300, h: plano?.alto ?? 180 };
      }),
    ];
    if (!puntos.length) return;
    const left = Math.min(...puntos.map(p => p.x));
    const top = Math.min(...puntos.map(p => p.y));
    const right = Math.max(...puntos.map(p => p.x + p.w));
    const bottom = Math.max(...puntos.map(p => p.y + p.h));
    const { w, h } = viewSize.current;
    const escala = Math.min(1, Math.max(ZOOM_MIN, Math.min((w - 48) / (right - left), (h - 48) / (bottom - top))));
    setSidebarOpen(false);
    setZoomLevel(escala);
    setTimeout(() => {
      desplazarA(Math.max(0, (left + right) * escala / 2 - w / 2), Math.max(0, (top + bottom) * escala / 2 - h / 2), true);
    }, 80);
  };
  // al comparar versiones, cada lado arranca mostrando toda la topología (cuando ya se midieron las cajas)
  const ajustarRef = useRef(ajustarTodaTopologia);
  ajustarRef.current = ajustarTodaTopologia;
  const conMarcas = !!marcas;
  useEffect(() => {
    // si llega con un equipo a enfocar (el primer cambio), se queda en él
    if (!conMarcas || focoInicial) return;
    const t = setTimeout(() => ajustarRef.current(), 450);
    return () => clearTimeout(t);
  }, [conMarcas]);

  // el equipo y su eliminador se acomodan como un bloque para que no queden separados
  const colocarNuevoEquipo = (id: ID, eliminadorId?: ID) => {
    const actual = useDataStore.getState();
    const nuevo = actual.devices[id];
    if (!nuevo || nuevo.buildingId || nuevo.containerId) { setPendingFocusId(id); return; }
    const medida = (d: DeviceInstance) => {
      const p = fichas[d.modelId] ? planoVista(fichas[d.modelId]) : null;
      return { w: p?.ancho ?? 300, h: p?.alto ?? 180 };
    };
    const eliminador = eliminadorId ? actual.devices[eliminadorId] : undefined;
    const propio = medida(nuevo), delEliminador = eliminador ? medida(eliminador) : undefined;
    const w = eliminador && delEliminador ? Math.max(propio.w, eliminador.x - nuevo.x + delEliminador.w) : propio.w;
    const h = eliminador && delEliminador ? Math.max(propio.h, eliminador.y - nuevo.y + delEliminador.h) : propio.h;
    const ocupados = [
      ...Object.values(actual.buildings).map(b => ({ x: b.x, y: b.y, w: boxSizes.current[b.id]?.width ?? 400, h: boxSizes.current[b.id]?.height ?? 300 })),
      ...Object.values(actual.containers).filter(c => !c.buildingId).map(c => ({ x: c.x, y: c.y, w: boxSizes.current[c.id]?.width ?? 350, h: boxSizes.current[c.id]?.height ?? 240 })),
      ...Object.values(actual.devices).filter(d => d.id !== id && d.id !== eliminadorId && !d.buildingId && !d.containerId)
        .map(d => ({ x: d.x, y: d.y, ...medida(d) })),
    ];
    let pos = { x: nuevo.x, y: nuevo.y };
    for (let i = 0; i < 100; i++) {
      const libre = ocupados.every(o => pos.x + w + 32 <= o.x || o.x + o.w + 32 <= pos.x || pos.y + h + 32 <= o.y || o.y + o.h + 32 <= pos.y);
      if (libre) break;
      pos = { x: nuevo.x + ((i + 1) % 4) * (w + 48), y: nuevo.y + Math.floor((i + 1) / 4) * (h + 48) };
    }
    if (pos.x !== nuevo.x || pos.y !== nuevo.y) {
      updateDevice(id, pos);
      if (eliminador) updateDevice(eliminador.id, { x: eliminador.x + pos.x - nuevo.x, y: eliminador.y + pos.y - nuevo.y });
    }
    setPendingFocusId(id);
  };

  useEffect(() => {
    if (!pendingFocusId || !devices[pendingFocusId]) return;
    const timer = setTimeout(() => { focusOnCanvas("device", pendingFocusId); setPendingFocusId(null); }, 100);
    return () => clearTimeout(timer);
  }, [pendingFocusId, devices]);

  useEffect(() => () => {
    if (focusTimer.current) clearTimeout(focusTimer.current);
  }, []);

  // Tamaño real de cada modelo dibujado. Al alejar el zoom (vista compacta) la tarjeta ocupa
  // lo mismo; si no, los equipos acomodados de lejos se enciman al acercar.
  const tamanosReales = useRef<Record<ID, { w: number; h: number }>>({});
  const medirReal = (modelId: ID) => (e: { nativeEvent: { layout: { width: number; height: number } } }) => {
    const { width, height } = e.nativeEvent.layout;
    if (width > 0 && height > 0) tamanosReales.current[modelId] = { w: Math.round(width), h: Math.round(height) };
  };
  const tamanoCompacto = (modelId: ID) => {
    const medido = tamanosReales.current[modelId];
    if (medido) return { width: medido.w - 8, height: medido.h - 8 }; // NodeCard suma 4 de margen por lado
    const plano = fichas[modelId] ? planoVista(fichas[modelId]) : null;
    return plano ? { width: plano.ancho, height: plano.alto + 30 } : { width: undefined, height: undefined };
  };

  /**
   * Copia de un equipo encima del velo, en el mismo lugar. Con `conMarca` lleva su marco de
   * comparación (Nuevo / Se quita / Cambió), corrido lo que mide ese marco para que la ficha no se mueva.
   */
  const alFrente = (deviceId: ID, conMarca = false) => {
    const d = devices[deviceId];
    const ficha = d && fichas[d.modelId];
    if (!d || !ficha || !conFicha) return null;
    const pos = d.containerId || d.buildingId ? nestedOrigins[deviceId] : { x: d.x, y: d.y };
    if (!pos) return null;
    const marca = conMarca ? marcaDe("equipo", deviceId) : undefined;
    const tarjeta = <FichaDispositivo ficha={ficha} marcas={d.puertosEstado} status={d.status} estado={estados.get(deviceId)} zoom={zoomLevel} simplificada={simplificada} rotulo={rotuloDe(deviceId)}
      onPortPress={puerto => tocarPuerto(deviceId, puerto)}
      onPortLongPress={puerto => { setPendingPort(null); setPortInfo({ deviceId, puerto: poloPrincipalDeJack(ficha, puerto) }); }} />;
    if (marca) return <View key={deviceId} testID={`al-frente-${marca}-${deviceId}`} pointerEvents="box-none"
      style={[styles.marcaEquipo, { position: "absolute", left: pos.x - MARCO_MARCA.x, top: pos.y - MARCO_MARCA.y, borderColor: PINTA_MARCA[marca].borde, backgroundColor: PINTA_MARCA[marca].fondo }]}>
      <Text style={[styles.marcaEtiqueta, { backgroundColor: PINTA_MARCA[marca].borde }]}>{PINTA_MARCA[marca].texto}</Text>
      {tarjeta}
    </View>;
    return <View key={deviceId} pointerEvents="box-none" style={{ position: "absolute", left: pos.x, top: pos.y }}>{tarjeta}</View>;
  };

  const deviceCard = (deviceId: ID) => {
    const d = devices[deviceId];
    if (!d) return null;
    const model = deviceModels[d.modelId];
    const type = model ? getDeviceTypes(model.classificationId).find((t) => t.id === model.typeId) : undefined;
    const ficha = fichas[d.modelId];
    const marca = marcaDe("equipo", d.id);
    if (marca) return <View key={d.id} testID={`marca-${marca}-${d.id}`} style={[styles.marcaEquipo, { borderColor: PINTA_MARCA[marca].borde, backgroundColor: PINTA_MARCA[marca].fondo }]}>
      <Text style={[styles.marcaEtiqueta, { backgroundColor: PINTA_MARCA[marca].borde }]}>{PINTA_MARCA[marca].texto}</Text>
      {tarjetaEquipo(d, model, ficha)}
    </View>;
    return tarjetaEquipo(d, model, ficha);
  };
  const tarjetaEquipo = (d: DeviceInstance, model: DeviceModel | undefined, ficha: FichaModelo | undefined) => {
    if (ficha && conFicha) return <View key={d.id} ref={node => { nestedRefs.current[d.id] = node; }}
      onLayout={e => { medirAnidados(); medirReal(d.modelId)(e); }}>
      <FichaDispositivo ficha={ficha} marcas={d.puertosEstado} status={d.status} estado={estados.get(d.id)} selected={pendingPort?.deviceId === d.id || (objectMenu?.type === "device" && objectMenu.id === d.id) || enDetalle(d.id)}
        onPress={() => handleDeviceSingleTap(d.id)} onDoublePress={() => handleDeviceDoubleTap(d.id)}
        onPortPress={puerto => tocarPuerto(d.id, puerto)}
        onPortLongPress={puerto => { setPendingPort(null); setPortInfo({ deviceId: d.id, puerto: poloPrincipalDeJack(ficha, puerto) }); }}
        onPortLayout={(id, punto) => guardarAncla(d.id, id, punto)}
        zoom={zoomLevel} simplificada={simplificada} rotulo={rotuloDe(d.id)} />
    </View>;
    return (
      <View key={d.id}>
      <NodeCard
        {...tamanoCompacto(d.modelId)}
        icon={deviceIcon(d.modelId)}
        title={model?.name ?? "Dispositivo"}
        subtitle={d.status !== "operativo" ? d.status : model?.brand}
        color={STATUS_COLOR[d.status]}
        selected={pendingSource === d.id || (objectMenu?.type === "device" && objectMenu.id === d.id) || enDetalle(d.id)}
        onPress={() => handleDeviceSingleTap(d.id)}
        onDoublePress={() => handleDeviceDoubleTap(d.id)}
      />
      {rotuloTarjeta(d.id, d.modelId)}
      </View>
    );
  };

  const containerBox = (c: Container, draggable: boolean, solo?: ID[] | null) => {
    const type = containerTypes.find((t) => t.id === c.typeId);
    const childDevices = devicesList.filter((d) => d.containerId === c.id && (!solo || solo.includes(d.id)));
    const isHover = hoverTarget?.kind === "container" && hoverTarget.id === c.id;
    return (
      <GroupBox
        key={c.id}
        zoom={zoomLevel}
        x={draggable ? c.x : undefined}
        y={draggable ? c.y : undefined}
        onMove={draggable ? (x, y) => { terminarEnVivo({ kind: "container", id: c.id, dx: x - c.x, dy: y - c.y }); moveContainer(c.id, x, y); } : undefined}
        onDragMove={draggable ? (x, y) => { handleContainerDragMove(x, y); moverEnVivo("container", c.id, c, x, y); } : undefined}
        onDrop={draggable ? (x, y) => handleContainerDrop(c.id, x, y) : undefined}
        onDragCancel={draggable ? () => { terminarEnVivo(); clearDrag(); } : undefined}
        onDragStart={draggable ? closeObjectMenuOnDrag : undefined}
        icon={type?.icon ?? "server"}
        title={marcaDe("contenedor", c.id) ? `${c.name} · ${PINTA_MARCA[marcaDe("contenedor", c.id)!].texto}` : c.name}
        subtitle={type?.label}
        accentColor={marcaDe("contenedor", c.id) ? PINTA_MARCA[marcaDe("contenedor", c.id)!].borde : "#7C3AED"}
        onEdit={soloLectura ? undefined : () => setContainerForm({ visible: true, id: c.id })}
        onHeaderSingleTap={soloLectura ? () => abrirDetalle({ type: "container", id: c.id }) : () => { setObjectMenu({ type: "container", id: c.id }); seguirDetalle({ type: "container", id: c.id }); }}
        onAdd={soloLectura ? undefined : () => setDeviceForm({ visible: true, at: { x: c.x, y: c.y, buildingId: c.buildingId, containerId: c.id } })}
        onAbrir={onAbrirContenedor && !enContenedor ? () => onAbrirContenedor(c.id) : undefined}
        bloqueado={soloLectura}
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
        zoom={zoomLevel}
        x={b.x}
        y={b.y}
        onMove={(x, y) => { terminarEnVivo({ kind: "building", id: b.id, dx: x - b.x, dy: y - b.y }); moveBuilding(b.id, x, y); }}
        onDragMove={(x, y) => moverEnVivo("building", b.id, b, x, y)}
        onDragCancel={terminarEnVivo}
        onDragStart={closeObjectMenuOnDrag}
        icon="building"
        title={marcaDe("edificio", b.id) ? `${b.name} · ${PINTA_MARCA[marcaDe("edificio", b.id)!].texto}` : b.name}
        subtitle="Edificio"
        accentColor={marcaDe("edificio", b.id) ? PINTA_MARCA[marcaDe("edificio", b.id)!].borde : "#1D4ED8"}
        onEdit={soloLectura ? undefined : () => setBuildingForm({ visible: true, id: b.id })}
        onHeaderSingleTap={soloLectura ? () => abrirDetalle({ type: "building", id: b.id }) : () => { setObjectMenu({ type: "building", id: b.id }); seguirDetalle({ type: "building", id: b.id }); }}
        onAdd={soloLectura ? undefined : () => setBuildingAddMenu({ visible: true, buildingId: b.id })}
        bloqueado={soloLectura}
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

  const fichaInfo = portInfo ? fichas[devices[portInfo.deviceId]?.modelId] : undefined;
  const infoJack = !!portInfo && !!fichaInfo && nombreDeConector(fichaInfo, portInfo.puerto) !== portInfo.puerto.id;

  // ---- cables que salen (vista de contenedor): primer toque resalta, segundo sigue el cable ----
  const tocarSalida = (id: ID) => {
    if (cableSel === id) { onSalida?.(id); return; }
    setObjectMenu(null);
    setPendingPort(null);
    setBurbuja(false);
    setCableSel(id);
  };
  const propsSalidas = enContenedor ? {
    salidas, dentro, anclaPuerto, getAnchorPos, borde: ORIGEN_CONTENEDOR + cajaContenedor.w, ancho: lienzo.w, alto: lienzo.h, resaltada: cableSel,
    color: (c: Connection) => {
      const pA = c.sourcePort ? getPuerto(c.sourceDeviceId, c.sourcePort) : undefined, pB = c.targetPort ? getPuerto(c.targetDeviceId, c.targetPort) : undefined;
      return colorDeCable(c, pA, pB);
    },
    etiqueta: (id: ID) => {
      const d = devices[id];
      const lugar = d?.containerId ? containers[d.containerId]?.name : d?.buildingId ? buildings[d.buildingId]?.name : undefined;
      return `${(d && fichas[d.modelId]?.modelo) ?? deviceLabel(id)}${lugar ? ` · ${lugar}` : ""}`;
    },
    onSalida: tocarSalida,
  } : null;

  // ---- barra de ayuda contextual ----
  const fichaPendiente = pendingPort ? fichas[devices[pendingPort.deviceId]?.modelId] : undefined;
  const nombrePendiente = pendingPort && fichaPendiente ? nombreDeConector(fichaPendiente, pendingPort.puerto) : pendingPort?.puerto.id;
  const esPlugPendiente = !!pendingPort && nombrePendiente !== pendingPort.puerto.id;
  let helpText: string;
  if (navMode === "pan") {
    helpText = "Arrastra para recorrer el lienzo. Pulsa Editar para mover o modificar elementos.";
  } else if (connectMode) {
    helpText = pendingPort ? `Toca el puerto destino para conectar desde ${nombrePendiente}…`
      : pendingSource ? "Toca el dispositivo destino para crear la conexión…"
        : "Toca un puerto de la ficha para empezar la conexión…";
  } else if (draggingKind && hoverTarget) {
    const targetLabel =
      hoverTarget.kind === "container"
        ? containers[hoverTarget.id]?.name ?? "el contenedor"
        : buildings[hoverTarget.id]?.name ?? "el edificio";
    helpText = `Suelta para colocar dentro de "${targetLabel}"…`;
  } else if (statusMessage) {
    helpText = statusMessage;
  } else if (soloLectura) {
    helpText = "Desliza para recorrer el lienzo · Toca un equipo, un borne o un cable para ver sus datos";
  } else if (pendingSource) {
    helpText = "Toca el dispositivo destino…";
  } else if (pendingPort) {
    helpText = esPlugPendiente ? `Toca el equipo o su entrada CD para conectar el ${nombrePendiente}…`
      : `Toca el puerto destino para conectar desde ${nombrePendiente}…`;
  } else if (isEmptyCanvas) {
    helpText = "Empieza aquí: da doble tap en el lienzo para crear un edificio, un contenedor o un dispositivo.";
  } else {
    helpText = DEFAULT_HELP;
  }

  // en el móvil va primero para que no quede escondido al final de la fila desplazable
  // en el teléfono el ! va al principio de la barra para que se vea sin desplazarla
  const botonAyuda = recomendaciones ? <TouchableOpacity ref={botonRecom} style={[styles.helpBtn, styles.recomBtn, panelRecom && recomendacionesAbiertas && styles.recomBtnActivo]}
      onPress={() => panelRecom ? (recomendacionesAbiertas ? cerrarRecomendaciones() : setRecomendacionesAbiertas(true)) : setRecomendacionesAbiertas(true)} testID="canvas-recomendaciones"
      accessibilityRole="button" accessibilityState={panelRecom ? { expanded: recomendacionesAbiertas } : undefined} accessibilityLabel={`Cómo conectar${recomendaciones.pendientes ? `: ${recomendaciones.pendientes} ${recomendaciones.pendientes === 1 ? "paso pendiente" : "pasos pendientes"}` : ""}`}>
      <Text style={[styles.helpBtnText, styles.recomBtnText]}>!</Text>
      {recomendaciones.pendientes ? <View style={styles.recomGlobo}><Text style={styles.recomGloboTexto}>{recomendaciones.pendientes > 9 ? "9+" : recomendaciones.pendientes}</Text></View> : null}
    </TouchableOpacity> : <TouchableOpacity style={styles.helpBtn} onPress={() => setShowGuide(true)} accessibilityLabel="Ver la guía">
      <Text style={styles.helpBtnText}>?</Text>
    </TouchableOpacity>;
  const botonPantallaCompleta = onPantallaCompleta ? <TouchableOpacity accessibilityRole="button" accessibilityLabel="Ver el lienzo en pantalla completa" testID="pantalla-completa"
    style={[styles.listBtn, { flexDirection: "row", alignItems: "center", gap: 6 }]} onPress={() => onPantallaCompleta(true)}>
    <Maximize size={15} color="#374151" />
    {compact ? null : <Text style={styles.listBtnText}>Pantalla completa</Text>}
  </TouchableOpacity> : null;

  return (
    <View style={{ flex: 1, minHeight: 0, minWidth: 0, width: "100%", alignSelf: "stretch", overflow: "hidden" }}>
      {/* ---- barra superior ---- */}
      {pantallaCompleta ? <View style={styles.flotanteCompleta} testID="pantalla-completa-controles">
        <TouchableOpacity accessibilityLabel="Ajustar toda la topología" style={[styles.listBtn, styles.botonFlotante]} onPress={ajustarTodaTopologia}>
          <Text style={styles.listBtnText}>Ajustar</Text>
        </TouchableOpacity>
        <TouchableOpacity accessibilityRole="button" accessibilityLabel="Salir de pantalla completa" testID="pantalla-completa-salir"
          style={[styles.listBtn, styles.botonFlotante, { flexDirection: "row", alignItems: "center", gap: 6 }]} onPress={() => onPantallaCompleta?.(false)}>
          <Minimize2 size={16} color="#374151" />
          {compact ? null : <Text style={styles.listBtnText}>Salir de pantalla completa</Text>}
        </TouchableOpacity>
      </View> : null}
      {pantallaCompleta ? null : <View style={[styles.topBar, compact && { paddingHorizontal: 8, paddingTop: Platform.OS === 'web' ? 5 : 46, paddingBottom: 5, gap: 5 }]}>
        <TouchableOpacity style={{ flex: 1, minWidth: compact ? 100 : 160 }} disabled={soloLectura} onPress={() => setDiagramSettings(true)}>
          <Text style={[styles.diagramName, compact && { fontSize: 15 }]} numberOfLines={1}>
            {diagram.name}
          </Text>
          {compact ? null : <Text style={styles.diagramSub}>{soloLectura ? "Solo para ver" : diagram.address || "Toca para editar datos del diagrama"}</Text>}
        </TouchableOpacity>
        {[
          { id: "sitio", corto: "Sitio", texto: `Sitio: ${diagram.operativeStatus}`, color: STATUS_COLOR[diagram.operativeStatus] },
          { id: "topologia", corto: "Topología", texto: `Topología: ${topologia.estado}`, color: topologia.bloqueos ? '#B91C1C' : topologia.apagados.length ? '#D97706' : '#16A34A' },
        ].map(e => compact && !estadosAbiertos
          ? <TouchableOpacity key={e.id} onPress={() => setEstadosAbiertos(true)} accessibilityRole="button" accessibilityLabel={e.texto} testID={`estado-${e.id}`}
              style={styles.estadoCorto}>
              <View style={[styles.estadoPunto, { backgroundColor: e.color }]} />
              <Text style={styles.estadoCortoTexto}>{e.corto}</Text>
            </TouchableOpacity>
          : <TouchableOpacity key={e.id} disabled={!compact} onPress={() => setEstadosAbiertos(false)} testID={`estado-${e.id}`}
              style={[styles.statusBadge, { backgroundColor: e.color }]}>
              <Text style={styles.statusBadgeText}>{e.texto}</Text>
            </TouchableOpacity>)}
        <View style={{ flexGrow: 0, maxWidth: '100%', width: compact ? '100%' : undefined }}>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, maxWidth: '100%', width: compact ? '100%' : undefined }} contentContainerStyle={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}
          scrollEventThrottle={32} onLayout={e => { const ancho = e.nativeEvent.layout.width; setBarraHerr(b => b.ancho === ancho ? b : { ...b, ancho }); }}
          onContentSizeChange={w => setBarraHerr(b => b.contenido === w ? b : { ...b, contenido: w })}
          onScroll={e => { const x = e.nativeEvent.contentOffset.x; setBarraHerr(b => Math.abs(b.x - x) < 2 ? b : { ...b, x }); }}>
        {compact ? botonPantallaCompleta : null}
        {compact && recomendaciones ? botonAyuda : null}
        {soloLectura ? null : <TouchableOpacity
          style={[styles.connectBtn, connectMode && styles.connectBtnActive]}
          onPress={() => {
            setNavMode("edit");
            setConnectMode((v) => !v);
            setPendingSource(null);
            setPendingPort(null);
          }}
        >
          <Text style={{ color: connectMode ? "#fff" : "#2563EB", fontWeight: "700", fontSize: 12 }}>
            {connectMode ? (pendingSource ? "Elige destino…" : "Elige origen…") : "Conectar"}
          </Text>
        </TouchableOpacity>}
        {soloLectura ? null : <TouchableOpacity
          style={[styles.navModeBtn, navMode === "pan" && styles.navModeBtnActive]}
          onPress={() => {
            setNavMode((v) => (v === "edit" ? "pan" : "edit"));
            setConnectMode(false);
            setPendingSource(null);
            setPendingPort(null);
            setObjectMenu(null);
            lastTap.current = null;
            clearDrag();
          }}
        >
          {navMode === "edit" ? <Hand size={16} color="#374151" /> : <MousePointer2 size={16} color="#fff" />}
          <Text style={[styles.navModeBtnText, navMode === "pan" && { color: "#fff" }]}>{navMode === "edit" ? "Desplazar" : "Editar"}</Text>
        </TouchableOpacity>}
        {soloLectura ? null : <View style={styles.zoomCluster}>
          <TouchableOpacity accessibilityLabel="Deshacer (Ctrl+Z)" accessibilityState={{ disabled: !puedeDeshacer }}
            disabled={!puedeDeshacer} style={[styles.zoomBtn, !puedeDeshacer && styles.botonApagado]} onPress={deshacer}>
            <Undo2 size={15} color="#374151" />
          </TouchableOpacity>
          <View style={styles.zoomDivider} />
          <TouchableOpacity accessibilityLabel="Rehacer (Ctrl+Y)" accessibilityState={{ disabled: !puedeRehacer }}
            disabled={!puedeRehacer} style={[styles.zoomBtn, !puedeRehacer && styles.botonApagado]} onPress={rehacer}>
            <Redo2 size={15} color="#374151" />
          </TouchableOpacity>
        </View>}
        <TouchableOpacity accessibilityLabel="Ajustar toda la topología" style={styles.listBtn} onPress={ajustarTodaTopologia}>
          <Text style={styles.listBtnText}>Ajustar</Text>
        </TouchableOpacity>
        <TouchableOpacity style={[styles.listBtn, sidebarOpen && { backgroundColor: "#F3F4F6" }]} onPress={() => setSidebarOpen((v) => !v)}>
          <Text style={styles.listBtnText}>Lista</Text>
        </TouchableOpacity>
        {compact && recomendaciones ? null : botonAyuda}
        {compact && <TouchableOpacity style={styles.listBtn} onPress={() => setShowHelp(v => !v)} accessibilityLabel="Mostrar u ocultar ayuda">
          <Text style={styles.listBtnText}>Ayuda</Text>
        </TouchableOpacity>}
        {compact ? null : botonPantallaCompleta}
        </ScrollView>
        {hayMasHerramientas ? <View pointerEvents="none" testID="herramientas-mas" style={styles.pistaHerramientas}>
          <ChevronRight size={16} color="#6B7280" />
        </View> : null}
        </View>
      </View>}

      {guia && recomendaciones ? (pasoGuia
        ? <BarraGuia testID="guia" titulo={`${pasoGuia.numero ? `Paso ${pasoGuia.numero}` : "Sigue"} · ${pasoGuia.paso.destinos ? "une los bornes que laten" : "haz esto"}`}
          texto={pasoGuia.paso.texto} onVer={centrarGuia} onCerrar={() => setGuia(false)} />
        : <BarraGuia testID="guia" listo titulo="Todas las conexiones están listas" texto="Sigue con Energizar en el ! cuando vayas a encender." onCerrar={() => setGuia(false)} />) : null}
      {simulacion ? <BarraGuia testID="simulacion" titulo={`Si quitas ${simulacion.texto.split(":")[0]}`}
        texto={simulacion.sinEnergia?.length ? `Se quedan sin energía: ${simulacion.sinEnergia.join(", ")}.`
          : simulacion.peligro === "descarga" ? "La batería deja de cargarse: lo demás sigue encendido hasta que se descargue."
          : "Ningún otro equipo se queda sin energía."}
        onVer={() => focusOnCanvas("device", simulacion.equipos[0])} onCerrar={() => setSimulacion(null)} /> : null}
      {(((!compact || showHelp) && !pantallaCompleta) || draggingKind || statusMessage || connectMode || pendingPort) && <Text style={[styles.helpText, !!(draggingKind || statusMessage || connectMode) && styles.helpTextActive]} testID="canvas-help">
        {helpText}
      </Text>}

      {/* ---- lienzo ---- */}
      <View style={styles.filaLienzo}>
      <View testID="canvas-viewport" ref={viewportRef} {...gestosZoom} style={styles.viewport} onLayout={(e) => {
        viewSize.current = { w: e.nativeEvent.layout.width, h: e.nativeEvent.layout.height };
        setVista(v => v.w === viewSize.current.w && v.h === viewSize.current.h ? v : { ...viewSize.current });
      }}>
      <ScrollView
          horizontal={!SCROLL_UNICO}
          ref={hScrollRef}
          scrollEnabled={!desplazamientoBloqueado}
          contentContainerStyle={SCROLL_UNICO ? { flex: 1 } : { width: lienzo.w * zoomLevel }}
          onScroll={(e) => { scrollOffset.current.x = e.nativeEvent.contentOffset.x; handleCanvasScroll(); }}
          scrollEventThrottle={16}
        >
          <ScrollView
            ref={vScrollRef}
            scrollEnabled={!desplazamientoBloqueado}
            style={SCROLL_UNICO ? ({ overflowX: "auto", overflowY: "auto" } as any) : undefined}
            contentContainerStyle={SCROLL_UNICO ? { width: lienzo.w * zoomLevel, height: lienzo.h * zoomLevel } : { height: lienzo.h * zoomLevel }}
            onScroll={(e) => {
              if (SCROLL_UNICO) scrollOffset.current.x = e.nativeEvent.contentOffset.x;
              scrollOffset.current.y = e.nativeEvent.contentOffset.y;
              handleCanvasScroll();
            }}
            scrollEventThrottle={16}
          >
          <View
            pointerEvents={navMode === "pan" ? "none" : "auto"}
            ref={canvasRef}
            style={[styles.canvas, { width: lienzo.w, height: lienzo.h, transform: [{ scale: zoomLevel }], transformOrigin: "0 0" }]}
            onStartShouldSetResponder={() => navMode !== "pan"}
            onResponderGrant={inicioPresion}
            onResponderMove={moverPresion}
            onResponderTerminate={cortarPresion}
            onResponderRelease={handleBackgroundPress}
          >
            <EscalaLienzo.Provider value={zoomLevel}><BloqueoDesplazamiento.Provider value={bloquearDesplazamiento}><VentanaSvg.Provider value={Platform.OS === "web" ? null : ventanaSvg ?? { x: 0, y: 0, w: vista.w / zoomLevel, h: vista.h / zoomLevel, zoom: zoomLevel }}>
<ConnectionsLayer
              connections={cablesDibujados}
              getDevicePos={getAnchorPos}
              getPortAnchor={anclaPuerto}
              getPort={getPuerto}
              resultados={resultados}
              width={lienzo.w}
              height={lienzo.h}
              canvasOrigin={canvasOrigin}
              zoom={zoomLevel}
              highlightNonce={focusHighlight?.nonce}
              onPressConnection={handlePressConnection}
              buscarCable={buscarCable}
              situacion={situacionDe}
              realce={marcas ? c => { const m = marcaDe("cable", c.id); return m ? PINTA_MARCA[m].borde : undefined; } : undefined}
              highlight={cableSel ?? (focusHighlight?.kind === "connection" ? focusHighlight.id : null)}
            />

            {enContenedor ? <View style={{ position: "absolute", left: ORIGEN_CONTENEDOR, top: ORIGEN_CONTENEDOR }} testID="vista-contenedor"
              onLayout={e => { const { width, height } = e.nativeEvent.layout; setCajaContenedor(v => v.w === width && v.h === height ? v : { w: width, h: height }); }}>
              <View style={{ gap: ambosDe ? SEPARACION_AMBOS : 0, alignItems: "flex-start" }}>
                {cajasVista.map(c => containerBox(c, false, extremosVista))}
                {sueltosVista.map(id => <View key={id} testID={`suelto-${id}`}>{deviceCard(id)}</View>)}
              </View>
            </View> : null}
            {propsSalidas ? <SalidasContenedor {...propsSalidas} /> : null}

            {enContenedor ? null : buildingsList.map((b) => buildingBox(b))}
            {enContenedor ? null : topLevelContainers.map((c) => containerBox(c, true))}

            {enContenedor ? null : topLevelDevices.map((d) => {
              const model = deviceModels[d.modelId];
              const type = model ? getDeviceTypes(model.classificationId).find((t) => t.id === model.typeId) : undefined;
              const ficha = fichas[d.modelId];
              if (ficha && conFicha) return <Draggable key={d.id} x={d.x} y={d.y}
                onMove={(x, y) => { terminarEnVivo(); moveDevice(d.id, x, y); }}
                onDoubleTap={() => handleDeviceDoubleTap(d.id)}
                onDragMove={(x, y) => { handleDeviceDragMove(x, y); moverEnVivo("device", d.id, d, x, y); }} onDrop={(x, y) => handleDeviceDrop(d.id, x, y)}
                onDragCancel={() => { terminarEnVivo(); clearDrag(); }} onDragStart={closeObjectMenuOnDrag} captureTap={false} zIndex={2} bloqueado={soloLectura}>
                <View onLayout={medirReal(d.modelId)}>
                <FichaDispositivo ficha={ficha} marcas={d.puertosEstado} status={d.status} estado={estados.get(d.id)} selected={pendingPort?.deviceId === d.id || (objectMenu?.type === "device" && objectMenu.id === d.id) || enDetalle(d.id)}
                  onPress={() => handleDeviceSingleTap(d.id)} onDoublePress={() => handleDeviceDoubleTap(d.id)}
                  onPortPress={puerto => tocarPuerto(d.id, puerto)}
        onPortLongPress={puerto => { setPendingPort(null); setPortInfo({ deviceId: d.id, puerto: poloPrincipalDeJack(ficha, puerto) }); }}
                  onPortLayout={(id, punto) => guardarAncla(d.id, id, punto)}
                  zoom={zoomLevel} simplificada={simplificada} rotulo={rotuloDe(d.id)} />
                </View>
              </Draggable>;
              return (
                <CanvasNode
                    key={d.id}
                    {...tamanoCompacto(d.modelId)}
                    x={d.x}
                    y={d.y}
                    icon={deviceIcon(d.modelId)}
                    title={model?.name ?? "Dispositivo"}
                    subtitle={d.status !== "operativo" ? d.status : model?.brand}
                    color={STATUS_COLOR[d.status]}
                    selected={pendingSource === d.id || (objectMenu?.type === "device" && objectMenu.id === d.id) || enDetalle(d.id)}
                    onMove={(x, y) => { terminarEnVivo(); moveDevice(d.id, x, y); }}
                    onTap={() => handleDeviceSingleTap(d.id)}
                    onDoubleTap={() => handleDeviceDoubleTap(d.id)}
                    onDragMove={(x, y) => { handleDeviceDragMove(x, y); moverEnVivo("device", d.id, d, x, y); }}
                    onDrop={(x, y) => handleDeviceDrop(d.id, x, y)}
                    onDragCancel={() => { terminarEnVivo(); clearDrag(); }}
                    onDragStart={closeObjectMenuOnDrag}
                    bloqueado={soloLectura}
                    rotulo={rotuloTarjeta(d.id, d.modelId)}
                  />
              );
            })}

            {objectMenu?.type === "device" && (() => {
              const d = devices[objectMenu.id];
              const pos = d?.containerId || d?.buildingId ? nestedOrigins[objectMenu.id] : d && { x: d.x, y: d.y };
              return pos ? <BarraSeleccion key={objectMenu.id} x={pos.x} y={pos.y} zoom={zoomLevel} acciones={objectMenuActions} onClose={() => setObjectMenu(null)} /> : null;
            })()}

            {marcas && !cableSel && (() => {
              // Comparación: lo que cambió va al frente y lo demás se atenúa. Tocar un cable lo deja solo a él;
              // tocar fuera vuelve a esta vista.
              const cables = cablesDibujados.filter(c => marcaDe("cable", c.id));
              const equipos = new Set(Object.keys(marcas.equipo ?? {}).filter(id => devices[id]));
              for (const c of cables) { equipos.add(c.sourceDeviceId); equipos.add(c.targetDeviceId); }
              if (!cables.length && !equipos.size) return null;
              return <>
                <View testID="velo-cambios" pointerEvents="none" style={[styles.velo, { width: lienzo.w, height: lienzo.h }]} />
                <View testID="cambios-al-frente" pointerEvents="box-none" style={[styles.alFrente, { width: lienzo.w, height: lienzo.h }]}>
                  {/* los cables de aquí se tocan directo; un toque fuera de ellos sube al fondo del lienzo */}
                  <ConnectionsLayer connections={cables} getDevicePos={getAnchorPos} getPortAnchor={anclaPuerto} getPort={getPuerto}
                    resultados={resultados} width={lienzo.w} height={lienzo.h} canvasOrigin={canvasOrigin} zoom={zoomLevel} situacion={situacionDe}
                    onPressConnection={handlePressConnection}
                    realce={c => { const m = marcaDe("cable", c.id); return m ? PINTA_MARCA[m].borde : undefined; }} />
                  {[...equipos].map(id => alFrente(id, true))}
                  <ConnectionTerminalsLayer connections={cables} getPortAnchor={anclaPuerto} getPort={getPuerto} resultados={resultados} zoom={zoomLevel}
                    width={lienzo.w} height={lienzo.h} selectedConnectionId={null} pending={null} />
                </View>
              </>;
            })()}

            {cableSel && (() => {
              // Al tocar un cable, lo demás se atenúa y el cable, sus dos equipos y sus bornes quedan al frente.
              const c = cablesDibujados.find(x => x.id === cableSel);
              const salida = !c && propsSalidas ? salidas.find(x => x.id === cableSel) : undefined;
              if (!c && !salida) return null;
              if (salida && propsSalidas) return <>
                {/* cable que sale: al frente quedan su equipo de adentro, el tramo y la etiqueta (el segundo toque la sigue) */}
                <View testID="velo-cable" pointerEvents="none" style={[styles.velo, { width: lienzo.w, height: lienzo.h }]} />
                <View testID="cable-al-frente" pointerEvents="box-none" style={[styles.alFrente, { width: lienzo.w, height: lienzo.h }]}>
                  {alFrente(dentro(salida.sourceDeviceId) ? salida.sourceDeviceId : salida.targetDeviceId)}
                  <SalidasContenedor {...propsSalidas} solo={salida.id} />
                </View>
              </>;
              if (!c) return null;
              return <>
                {/* un toque fuera del cable llega al fondo del lienzo, que lo cierra */}
                <View testID="velo-cable" pointerEvents="none" style={[styles.velo, { width: lienzo.w, height: lienzo.h }]} />
                <View testID="cable-al-frente" pointerEvents="box-none" style={[styles.alFrente, { width: lienzo.w, height: lienzo.h }]}>
                  <View pointerEvents="none" style={StyleSheet.absoluteFill}>
                  <ConnectionsLayer connections={[c]} getDevicePos={getAnchorPos} getPortAnchor={anclaPuerto} getPort={getPuerto}
                    resultados={resultados} width={lienzo.w} height={lienzo.h} canvasOrigin={canvasOrigin} zoom={zoomLevel}
                    highlight={cableSel} highlightNonce={focusHighlight?.nonce} situacion={situacionDe} />
                  </View>
                  {alFrente(c.sourceDeviceId)}
                  {c.targetDeviceId !== c.sourceDeviceId && alFrente(c.targetDeviceId)}
                  <ConnectionTerminalsLayer connections={[c]} getPortAnchor={anclaPuerto} getPort={getPuerto} resultados={resultados} zoom={zoomLevel}
                    width={lienzo.w} height={lienzo.h} selectedConnectionId={cableSel} pending={null} />
                </View>
              </>;
            })()}

            {cableSel && burbuja && connections[cableSel] && (() => {
              const c = connections[cableSel];
              const extremo = (deviceId: ID, puerto?: string) => (puerto ? anclaPuerto(deviceId, puerto) : null)
                ?? (() => { const p = getAnchorPos(deviceId); return p ? { x: p.x + 40, y: p.y + 30 } : null; })();
              const a = extremo(c.sourceDeviceId, c.sourcePort), b = extremo(c.targetDeviceId, c.targetPort);
              if (!a || !b) return null;
              const pA = c.sourcePort ? getPuerto(c.sourceDeviceId, c.sourcePort) : undefined;
              const pB = c.targetPort ? getPuerto(c.targetDeviceId, c.targetPort) : undefined;
              const medio = pA && pB ? medioCable(pA, pB) : undefined;
              const destinoMagnitudes = magnitudesEnergia.get(c.targetDeviceId);
              const origenMagnitudes = magnitudesEnergia.get(c.sourceDeviceId);
              const voltajeReal = medio === 'ca' ? destinoMagnitudes?.voltajeCA ?? origenMagnitudes?.voltajeCA
                : medio === 'cd' ? destinoMagnitudes?.voltajeEntrada ?? origenMagnitudes?.voltajeEntrada
                  : destinoMagnitudes?.poeEntradaV ?? origenMagnitudes?.poeEntradaV;
              const origenNombre = fichas[devices[c.sourceDeviceId]?.modelId]?.rol === 'linea-ca' ? 'CFE'
                : fichas[devices[c.sourceDeviceId]?.modelId]?.rol === 'linea-cd'
                  ? devices[c.sourceDeviceId]?.ajustes?.origen ?? 'batería/solar' : deviceLabel(c.sourceDeviceId);
              return <TarjetaCable
                x={(a.x + b.x) / 2} y={(a.y + b.y) / 2}
                zoom={zoomLevel}
                color={colorDeCable(c, pA, pB)}
                colorManual={!!c.colorManual}
                avisoColor={avisoPolaridad(c, pA, pB)}
                onColor={soloLectura ? undefined : hex => {
                  // un cable con plug son dos conductores: los dos toman el mismo color
                  idsDelCable(connections, devices, fichas, c.id).forEach(id => updateConnection(id, hex
                    ? { color: hex, colorManual: true } : { color: colorPorDefecto(id), colorManual: false }));
                }}
                funcion={pA && pB ? describirCable(pA, pB) : cableTypes.find((t) => t.id === c.cableTypeId)?.label ?? "Cable"}
                recorrido={`${deviceLabel(c.sourceDeviceId)}:${nombrePuerto(c.sourceDeviceId, c.sourcePort)} → ${deviceLabel(c.targetDeviceId)}:${nombrePuerto(c.targetDeviceId, c.targetPort)}`}
                voltaje={voltajeReal !== undefined ? `${medio === 'ca' ? 'CA' : pA?.tipo === 'poe-out' || pB?.tipo === 'poe-in' ? 'PoE' : 'CD'}: ${voltajeReal} V · origen: ${origenNombre}${pA?.imax ? ` · máx. ${pA.imax} A` : ''}`
                  : pA?.v || pB?.v ? `Voltaje declarado: ${[pA?.v, pB?.v].filter(Boolean).map(String).join(' → ')} V` : undefined}
                hallazgos={resultados.get(c.id)?.hallazgos ?? []}
                fotos={c.photos}
estado={c.estado}
                unidadMedicion={unidadCable(pA, pB)}
                autor={autor}
                avisoCampo={situacionDe(c) === 'puerto-roto' ? 'Uno de sus puertos está marcado como No funciona.'
                  : situacionDe(c) === 'retirado' ? 'Va a un equipo retirado: para el análisis cuenta como desconectado.' : undefined}
                onEstado={soloLectura ? undefined : m => {
                  // los dos conductores de un cable con plug comparten el estado
                  idsDelCable(connections, devices, fichas, c.id).forEach(id => updateConnection(id, { estado: m ?? undefined }));
                }}
                onEditar={soloLectura ? undefined : () => { setConnectionForm({ visible: true, id: c.id }); setCableSel(null); }}
                onEliminar={soloLectura ? undefined : () => { idsDelCable(connections, devices, fichas, c.id).forEach(deleteConnection); setCableSel(null); showStatus("Cable quitado. Usa Deshacer para recuperarlo."); }}
                onCerrar={() => setBurbuja(false)}
                extra={extraCable ? extraCable({ tipo: "cable", id: [...idsDelCable(connections, devices, fichas, c.id)].sort()[0] ?? c.id,
                  nombre: `${deviceLabel(c.sourceDeviceId)} → ${deviceLabel(c.targetDeviceId)}` }) : undefined}
              />;
            })()}

            <ConnectionTerminalsLayer
              connections={cablesDibujados}
              getPortAnchor={anclaPuerto}
              getPort={getPuerto}
              resultados={resultados}
              width={lienzo.w}
              height={lienzo.h}
              selectedConnectionId={cableSel}
              zoom={zoomLevel}
              pending={pendingPort ? { deviceId: pendingPort.deviceId, portId: pendingPort.puerto.id } : null}
            />

            {pasoGuia ? <BornesGuia paso={pasoGuia.paso} anclaPuerto={anclaPuerto} zoom={zoomLevel} /> : null}
            {simulacion ? <MarcasSinEnergia quitado={simulacion.equipos[0]} apagados={simulacion.sinEnergiaIds ?? []} posicion={posicionEquipo} zoom={zoomLevel} /> : null}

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
            </VentanaSvg.Provider></BloqueoDesplazamiento.Provider></EscalaLienzo.Provider>
          </View>
        </ScrollView>
      </ScrollView>
      <LeyendaCables />

      {navMode === "pan" && (
        <View testID="canvas-pan-surface" style={[StyleSheet.absoluteFill, { cursor: "grab", touchAction: "none" } as any]} {...panResponder.panHandlers} />
      )}
      {/* zoom flotante abajo a la derecha del lienzo, como en los mapas */}
      <View style={styles.zoomFlotante} testID="canvas-zoom-flotante">
        <TouchableOpacity accessibilityLabel="Acercar lienzo" style={styles.zoomFlotanteBtn} onPress={handleZoomIn}>
          <ZoomIn size={20} color="#374151" />
        </TouchableOpacity>
        <View style={styles.zoomFlotanteDivisor} />
        <TouchableOpacity accessibilityLabel="Alejar lienzo" style={styles.zoomFlotanteBtn} onPress={handleZoomOut}>
          <ZoomOut size={20} color="#374151" />
        </TouchableOpacity>
        <View style={styles.zoomFlotanteDivisor} />
        <TouchableOpacity accessibilityLabel={`Zoom ${Math.round(zoomLevel * 100)} %. Restablecer a 100 %`} style={styles.zoomFlotanteBtn} onPress={handleZoomReset} testID="canvas-zoom">
          {zoomLevel === 1 ? <RotateCcw size={18} color="#374151" /> : <Text style={styles.zoomPorcentajeTexto}>{Math.round(zoomLevel * 100)}%</Text>}
        </TouchableOpacity>
      </View>
      {/* panel lateral profesional con buscador (a la derecha SOLO del lienzo) */}
      {sidebarOpen && (
        <RightCatalogOverlay
          buildings={buildings}
          containers={containers}
          devices={devices}
          connections={Object.fromEntries(cablesVisibles.map(c => [c.id, { ...c,
            sourcePort: c.sourcePort && nombrePuerto(c.sourceDeviceId, c.sourcePort),
            targetPort: c.targetPort && nombrePuerto(c.targetDeviceId, c.targetPort) }]))}
          deviceModels={deviceModels}
          containerTypes={containerTypes}
          deviceIcon={deviceIcon}
onSelect={(type, id) => focusOnCanvas(type, id)}
          onLocateConnection={(connId) => focusOnCanvas("connection", connId)}
          onClose={() => setSidebarOpen(false)}
        />
      )}
      {recomendaciones && panelRecom && !panelAlLado && recomendacionesAbiertas
        ? <PanelRecomendaciones flotante datos={recomendaciones} onClose={cerrarRecomendaciones} onGuia={soloLectura ? undefined : empezarGuia} guiando={guia} onSimular={simular} onVerEjemplo={onVerEjemplo ? () => { cerrarRecomendaciones(); onVerEjemplo(); } : undefined} /> : null}
      {panelRecom && !panelAlLado ? <DetalleEquipo {...detalleProps} modo="flotante" /> : null}
      </View>
      {recomendaciones && panelAlLado && recomendacionesAbiertas
        ? <PanelRecomendaciones datos={recomendaciones} onClose={cerrarRecomendaciones} onGuia={soloLectura ? undefined : empezarGuia} guiando={guia} onSimular={simular} onVerEjemplo={onVerEjemplo ? () => { cerrarRecomendaciones(); onVerEjemplo(); } : undefined} /> : null}
      {panelAlLado ? <DetalleEquipo {...detalleProps} modo="lateral" /> : null}
      </View>

      <AddMenu
        visible={menu.visible}
        x={menu.x}
        y={menu.y}
        bloqueadoHasta={menu.bloqueadoHasta}
        onClose={() => setMenu((m) => ({ ...m, visible: false }))}
        onAddBuilding={() => {
          setMenu((m) => ({ ...m, visible: false }));
          setBuildingForm({ visible: true, at: { x: menu.canvasX, y: menu.canvasY } });
        }}
        onAddContainer={() => {
          setMenu((m) => ({ ...m, visible: false }));
          setContainerForm({ visible: true, at: { x: menu.canvasX, y: menu.canvasY } });
        }}
        onAddDevice={() => {
          setMenu((m) => ({ ...m, visible: false }));
          setDeviceForm({ visible: true, at: { x: menu.canvasX, y: menu.canvasY } });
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

      {/* eliminar desde la barra del equipo, con confirmación que nombra lo que se pierde (QA-08) */}
      {(() => {
        const cables = borrarEquipo
          ? Object.values(connections).filter((c) => c.sourceDeviceId === borrarEquipo || c.targetDeviceId === borrarEquipo).length
          : 0;
        return (
          <ConfirmDialog
            visible={!!borrarEquipo}
            title={`¿Eliminar "${borrarEquipo ? deviceLabel(borrarEquipo) : ""}"?`}
            message={(cables === 1 ? "También se quitará su conexión. " : cables ? `También se quitarán sus ${cables} conexiones. ` : "Este equipo no tiene conexiones. ")
              + "Puedes recuperarlo con Deshacer (Ctrl+Z)."}
            onClose={() => setBorrarEquipo(null)}
            buttons={[
              { label: "Cancelar", style: "cancel", onPress: () => setBorrarEquipo(null) },
              { label: "Eliminar", style: "destructive", onPress: () => {
                if (borrarEquipo) deleteDevice(borrarEquipo);
                setBorrarEquipo(null);
                setObjectMenu(null);
                showStatus("Equipo eliminado. Usa Deshacer para recuperarlo.");
              } },
            ]}
          />
        );
      })()}

      {/* menú de acciones del objeto seleccionado (tap simple) */}
      <ActionSheetModal
        visible={!!objectMenu && objectMenu.type !== "device"}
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
        onCreated={colocarNuevoEquipo}
        onIrCatalogo={onIrCatalogo}
      />
      <ConnectionForm
        visible={connectionForm.visible}
        connectionId={connectionForm.id}
        createBetween={connectionForm.between}
        onClose={() => setConnectionForm({ visible: false })}
      />
      {recomendaciones && !panelRecom ? <Recomendaciones visible={recomendacionesAbiertas} datos={recomendaciones} onClose={() => setRecomendacionesAbiertas(false)} onGuia={soloLectura ? undefined : empezarGuia} onSimular={simular}
        onVerEjemplo={onVerEjemplo} /> : null}
      {!panelRecom ? <DetalleEquipo {...detalleProps} /> : null}
      <DeviceConnectionsModal
        visible={!!connectionsModal}
        deviceId={connectionsModal?.deviceId ?? null}
        onClose={() => setConnectionsModal(null)}
        onEditConnection={soloLectura ? undefined : (connId) => {
          setConnectionsModal(null);
          setConnectionForm({ visible: true, id: connId });
        }}
        onVerEnLienzo={(connId) => {
          setConnectionsModal(null);
          setObjectMenu(null);
          focusOnCanvas("connection", connId);
          setCableSel(connId);
          setBurbuja(true);
        }}
      />
      <DiagramSettingsForm visible={diagramSettings} onClose={() => setDiagramSettings(false)} />

      <GuideOverlay visible={showGuide} onClose={() => { setShowGuide(false); dismissGuide(); }} />

      {/* datos del puerto; un jack se describe como un solo conector, sin polos */}
      <Modal visible={!!portInfo} transparent animationType="fade" onRequestClose={() => setPortInfo(null)}>
        <View style={styles.bubbleShade}><ScrollView style={[styles.bubble, { flexGrow: 0, maxHeight: '92%' }]} contentContainerStyle={{ gap: 9 }} testID="burbuja-puerto">
          <Text style={styles.bubbleTitle}>{infoJack ? (portInfo?.puerto.sentido === 'salida' ? 'Plug CD' : 'Entrada CD (jack)') : `${portInfo?.puerto.nombre} · ${portInfo?.puerto.id}`}</Text>
          {portInfo && <>
            <Text style={styles.bubbleText}>Tipo: {portInfo.puerto.tipo} · Conector: {portInfo.puerto.conector.familia}{infoJack ? ' · Un solo conector: el centro es + y el exterior −' : portInfo.puerto.polaridad ? ` · Polaridad: ${portInfo.puerto.polaridad}` : ''}</Text>
            <Text style={styles.bubbleText}>{[
              portInfo.puerto.v !== undefined ? `V: ${Array.isArray(portInfo.puerto.v) ? portInfo.puerto.v.join('/') : portInfo.puerto.v}` : '',
              portInfo.puerto.vmax !== undefined ? `Vmax: ${portInfo.puerto.vmax}` : '',
              portInfo.puerto.imax !== undefined ? `Imax: ${portInfo.puerto.imax} A` : '',
              portInfo.puerto.poe ? `PoE: ${Array.isArray(portInfo.puerto.poe) ? portInfo.puerto.poe.join('/') : portInfo.puerto.poe}` : '',
            ].filter(Boolean).join(' · ')}</Text>
            {!!portInfo.puerto.nota && <Text style={styles.bubbleText}>{portInfo.puerto.nota}</Text>}
            <Text style={styles.bubbleText}>Conectado a: {Object.values(connections).filter(c =>
              (c.sourceDeviceId === portInfo.deviceId && c.sourcePort === portInfo.puerto.id) ||
              (c.targetDeviceId === portInfo.deviceId && c.targetPort === portInfo.puerto.id))
              .map(c => deviceLabel(c.sourceDeviceId === portInfo.deviceId ? c.targetDeviceId : c.sourceDeviceId)).join(', ') || 'ningún equipo'}</Text>
            {(() => {
              const clave = clavePuerto(fichaInfo, portInfo.puerto.id);
              const marca = devices[portInfo.deviceId]?.puertosEstado?.[clave];
              if (soloLectura) return marca ? <Text style={[styles.bubbleText, { color: '#B91C1C' }]}>{textoMarca(marca)}</Text> : null;
              return <EditorMarca key={`${portInfo.deviceId}:${clave}`} titulo={infoJack ? 'Estado del jack' : 'Estado del puerto'} marca={marca}
                motivos={motivosPuerto(portInfo.puerto)} unidad={unidadPuerto(portInfo.puerto)} autor={autor} testID="estado-puerto"
                efecto="no admite cables nuevos" onCambiar={m => marcarPuerto(portInfo.deviceId, clave, m)} />;
            })()}
          </>}
          <View style={styles.bubbleActions}>
            <TouchableOpacity onPress={() => setPortInfo(null)} testID="puerto-cerrar"><Text style={styles.bubbleLink}>Cerrar</Text></TouchableOpacity>
            {portInfo && marcaDePuerto(devices[portInfo.deviceId], fichaInfo, portInfo.puerto.id) ? null
              : <TouchableOpacity onPress={() => { setPendingPort(portInfo); setPortInfo(null); }}><Text style={styles.bubbleLink}>Conectar desde aquí</Text></TouchableOpacity>}
          </View>
        </ScrollView></View>
      </Modal>

      <Modal visible={!!validationBubble} transparent animationType="fade" onRequestClose={() => setValidationBubble(null)}>
        <View style={styles.bubbleShade}><View style={[styles.bubble, { borderColor: validationBubble?.nivel === 'BLOQUEO' ? '#DC2626' : '#D97706' }]}>
          <Text style={[styles.bubbleTitle, { color: validationBubble?.nivel === 'BLOQUEO' ? '#B91C1C' : '#92400E' }]}>{validationBubble?.nivel === 'BLOQUEO' ? 'Conexión bloqueada' : 'Aviso de conexión'}</Text>
          {validationBubble?.hallazgos.map((h, i) => <View key={`${h.codigo}-${i}`}><Text style={styles.bubbleText}>{h.mensaje}</Text><Text style={styles.bubbleText}>{h.sugerencia}</Text>
            {h.codigo === 'POE_INSUFICIENTE' && onVerCompatibles && <TouchableOpacity onPress={() => { setValidationBubble(null); onVerCompatibles(); }}>
              <Text style={styles.bubbleLink}>Ver equipos compatibles</Text>
            </TouchableOpacity>}
          </View>)}
          {marcaBloqueo && validationBubble?.hallazgos.some(h => h.codigo === 'PUERTO_MARCADO') ? <TouchableOpacity testID="quitar-marca"
            onPress={() => { marcarPuerto(marcaBloqueo.deviceId, marcaBloqueo.clave, null); setMarcaBloqueo(null); setValidationBubble(null); }}>
            <Text style={styles.bubbleLink}>Quitar marca (ya se reparó)</Text>
          </TouchableOpacity> : null}
          <TouchableOpacity style={styles.bubbleAction} onPress={() => { setValidationBubble(null); setMarcaBloqueo(null); }}><Text style={styles.bubbleActionText}>Entendido</Text></TouchableOpacity>
        </View></View>
      </Modal>
    </View>
  );
}

const styles = StyleSheet.create({
  marcaEquipo: { borderWidth: 3, borderRadius: 12, padding: 3, paddingTop: 22 },
  marcaEtiqueta: { position: 'absolute', top: 2, left: 6, color: '#fff', fontSize: 11, fontWeight: '800', paddingHorizontal: 6, paddingVertical: 1, borderRadius: 6, overflow: 'hidden' },
  pistaHerramientas: { position: 'absolute', right: 0, top: 0, bottom: 0, width: 32, alignItems: 'flex-end', justifyContent: 'center', paddingRight: 2,
    backgroundColor: 'rgba(255,255,255,0.92)', borderTopLeftRadius: 8, borderBottomLeftRadius: 8 },
  // cable tocado: el velo atenúa todo (encima de edificios y equipos, debajo de la tarjeta del cable)
  velo: { position: "absolute", left: 0, top: 0, zIndex: 20, elevation: 20, backgroundColor: "rgba(241,245,249,0.82)" },
  alFrente: { position: "absolute", left: 0, top: 0, zIndex: 21, elevation: 21 },
  // pan-x pan-y: un dedo desplaza; el pellizco ya no agranda la página, lo atiende el lienzo
  viewport: { flex: 1, minHeight: 0, position: "relative", overflow: "hidden", zIndex: 0, touchAction: "pan-x pan-y" } as any,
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
  flotanteCompleta: { position: "absolute", top: 8, right: 8, zIndex: 30, flexDirection: "row", gap: 6 },
  botonFlotante: { backgroundColor: "#fff", minHeight: 40, justifyContent: "center", shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4 },
  estadoCorto: { flexDirection: "row", alignItems: "center", gap: 5, paddingHorizontal: 8, minHeight: 32, borderRadius: 16, borderWidth: 1, borderColor: "#E5E7EB" },
  estadoPunto: { width: 10, height: 10, borderRadius: 5 },
  estadoCortoTexto: { fontSize: 12, fontWeight: "700", color: "#374151" },
  connectBtn: { borderWidth: 1.5, borderColor: "#2563EB", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  connectBtnActive: { backgroundColor: "#2563EB" },
  navModeBtn: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1.5, borderColor: "#9CA3AF", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  navModeBtnActive: { backgroundColor: "#2563EB", borderColor: "#2563EB" },
  navModeBtnText: { color: "#374151", fontWeight: "700", fontSize: 12 },
  zoomCluster: { flexDirection: "row", alignItems: "center", gap: 4, borderWidth: 1.5, borderColor: "#E5E7EB", borderRadius: 16, paddingHorizontal: 6, paddingVertical: 4 },
  zoomBtn: { width: 26, height: 26, alignItems: "center", justifyContent: "center" },
  botonApagado: { opacity: 0.35 },
  zoomPorcentaje: { minWidth: 26, height: 26, paddingHorizontal: 2, alignItems: "center", justifyContent: "center" },
  zoomPorcentajeTexto: { fontSize: 11, fontWeight: "700", color: "#374151" },
  zoomDivider: { width: 1, height: 18, backgroundColor: "#E5E7EB" },
  zoomFlotante: { position: "absolute", right: 12, bottom: 12, zIndex: 20, backgroundColor: "#fff", borderRadius: 12, borderWidth: 1, borderColor: "#E5E7EB",
    shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 6, shadowOffset: { width: 0, height: 2 }, elevation: 4, overflow: "hidden" },
  zoomFlotanteBtn: { width: 44, height: 44, alignItems: "center", justifyContent: "center" },
  zoomFlotanteDivisor: { height: 1, backgroundColor: "#E5E7EB", marginHorizontal: 8 },
  listBtn: { borderWidth: 1.5, borderColor: "#9CA3AF", borderRadius: 16, paddingHorizontal: 10, paddingVertical: 6 },
  listBtnText: { color: "#374151", fontWeight: "700", fontSize: 12 },
  helpBtn: { width: 30, height: 30, borderRadius: 15, borderWidth: 1.5, borderColor: "#9CA3AF", alignItems: "center", justifyContent: "center" },
  helpBtnText: { color: "#6B7280", fontWeight: "800", fontSize: 15 },
  recomBtn: { borderColor: "#F59E0B", backgroundColor: "#FFFBEB" },
  recomBtnActivo: { backgroundColor: "#FDE68A", borderColor: "#D97706" },
  filaLienzo: { flex: 1, minHeight: 0, flexDirection: "row" },
  recomBtnText: { color: "#B45309", fontWeight: "900" },
  recomGlobo: { position: "absolute", top: -6, right: -8, minWidth: 18, height: 18, borderRadius: 9, paddingHorizontal: 4, backgroundColor: "#DC2626", alignItems: "center", justifyContent: "center" },
  recomGloboTexto: { color: "#fff", fontSize: 10, fontWeight: "800" },
  helpText: { flexShrink: 0, zIndex: 1, fontSize: 12, lineHeight: 18, color: "#475569", paddingHorizontal: 16, paddingVertical: 8, backgroundColor: "#F8FAFC", borderBottomWidth: 1, borderBottomColor: "#E2E8F0" },
  helpTextActive: { color: "#2563EB", fontWeight: "600" },
  // sin menú del sistema ni lupa al dejar presionado (la presión larga abre el menú de agregar)
  canvas: { width: CANVAS_W, height: CANVAS_H, backgroundColor: "#F3F4F6", userSelect: "none", WebkitUserSelect: "none", WebkitTouchCallout: "none" } as any,
  bubbleShade: { flex: 1, justifyContent: 'center', alignItems: 'center', backgroundColor: 'rgba(15,23,42,0.45)', padding: 20 },
  bubble: { backgroundColor: '#FFF', borderColor: '#CBD5E1', borderWidth: 2, borderRadius: 12, padding: 16, width: '100%', maxWidth: 390, gap: 9 },
  bubbleTitle: { color: '#0F172A', fontWeight: '800', fontSize: 16 },
  bubbleText: { color: '#334155', fontSize: 12, lineHeight: 17 },
  bubbleActions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 18, marginTop: 8 },
  bubbleLink: { color: '#2563EB', fontWeight: '700' },
  bubbleAction: { alignSelf: 'flex-end', backgroundColor: '#2563EB', borderRadius: 7, paddingHorizontal: 14, paddingVertical: 9, marginTop: 8 },
  bubbleActionText: { color: '#FFF', fontWeight: '700' },
});
