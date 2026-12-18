import React, { useEffect, useMemo, useRef, useState } from "react";
import { LayoutChangeEvent, Platform, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { ArrowDown, ArrowLeft, ArrowRight, ArrowUp, Maximize, Minus, Plus, Trash2 } from "lucide-react-native";
import {
  ANCHO_RIEL_19_MM, ESTRUCTURAS, MM_POR_U, ZONA_SUELTOS, armarEscena, cajaMontaje, colorMedio, cuerpoMontaje, describirCable, escalaPantalla,
  limitesEscena, medioCable, medidasDe, moverMontaje, puertosFisicos, rutaCable, textoMedida, validarDiagrama, validarMontajes,
  type ConexionDiagrama, type Escena, type Montaje, type Posicion, type PuertoFisico,
} from "@compuzells/core";
import { useCatalogStore } from "../topology-app/store/catalogStore";
import { useZoomGestos } from "../topology-app/utils/useZoomGestos";
import { useDataStore } from "../topology-app/store/dataStore";
import type { Connection, Container, ID } from "../topology-app/types";
import { conductoresOcultos, idsDelCable } from "../topology-app/utils/cablePar";
import { estructuraDe, medidasDeModelo } from "../topology-app/utils/montaje";
import { ALTO_BOTON_MAS } from "./MenuMas";
import { colorDeCable } from "../topology-app/utils/colorCable";
import { cableActivo, conexionesActivas, marcaDePuerto, mensajeBloqueo } from "../topology-app/utils/estados";

const MARGEN_PX = 40;
// espacio para rótulos: arriba (barra de escala) y abajo (nombre de cada estructura)
const ARRIBA_PX = 30, ABAJO_PX = 70, DERECHA_PX = 160;
const TORRE = "#1F5E7A";
const RESALTE = "#2563EB";
const LETRA = "Inter, system-ui, sans-serif";
// por debajo de esta escala los rótulos se enciman: mejor desplazarse a los lados
const ESCALA_MINIMA = 0.11;
// un RJ45 mide 16 mm: con menos de 6 px en pantalla no se puede atinar al puerto correcto
const PUERTO_MINIMO_PX = 6;
// separación mínima entre rótulos de equipos de una misma estructura
const RENGLON_PX = 15;

type Extremo = { equipo: ID; puerto: string };

const comoConexion = (c: Connection): ConexionDiagrama =>
  ({ id: c.id, desde: c.sourceDeviceId, puertoDesde: c.sourcePort ?? "", hacia: c.targetDeviceId, puertoHacia: c.targetPort ?? "" });

const textoPosicion = (p: Posicion) =>
  "u" in p ? `U ${p.u}` : "alturaMm" in p ? `a ${textoMedida(p.alturaMm)} de la base` : `placa: ${Math.round(p.xMm)} × ${Math.round(p.yMm)} mm`;

interface Props {
  /** Cable que llegó desde un contenedor: se resalta con sus dos extremos. */
  cableResaltado?: ID | null;
  /** Contenedor que se pidió ver a escala: se resalta su estructura. */
  contenedorResaltado?: ID | null;
  /** Tocar un equipo abre su contenedor. */
  onAbrirContenedor: (id: ID) => void;
  /** Tocar un equipo sin contenedor lo muestra en el lienzo. */
  onAbrirEquipo?: (id: ID) => void;
  soloLectura?: boolean;
}

/** Vista física: cada contenedor del lienzo es una torre, rack o gabinete con sus medidas, y cada
 *  equipo va en su lugar, todo a una sola escala. Los cables son los mismos del lienzo. */
export default function EscalaReal({ cableResaltado, contenedorResaltado, onAbrirContenedor, onAbrirEquipo, soloLectura = false }: Props) {
  const containers = useDataStore(s => s.containers);
  const buildings = useDataStore(s => s.buildings);
  const devices = useDataStore(s => s.devices);
  const connections = useDataStore(s => s.connections);
  const deviceModels = useDataStore(s => s.deviceModels);
  const addConnection = useDataStore(s => s.addConnection);
  const deleteConnection = useDataStore(s => s.deleteConnection);
  const releaseDevice = useDataStore(s => s.releaseDevice);
  const fichas = useCatalogStore(s => s.fichas);

  const [area, setArea] = useState({ ancho: 0, alto: 0 });
  const [zoom, setZoom] = useState<number | null>(null);
  // en el teléfono (vertical) el dibujo arranca llenando el alto y se desliza de lado; "Ver todo" lo mete completo
  const [verTodo, setVerTodo] = useState(false);
  const [seleccion, setSeleccion] = useState<Extremo | null>(null);
  const [cableElegido, setCableElegido] = useState<ID | null>(null);
  // cable al frente, como en el lienzo: el primer toque lo resalta y el segundo abre su detalle
  const [foco, setFoco] = useState<ID | null>(cableResaltado ?? null);
  const [panel, setPanel] = useState<ID | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  // equipo que se iba a salir de su estructura: se pregunta antes de sacarlo
  const [sacar, setSacar] = useState<{ id: ID; nombre: string; lugar: string } | null>(null);
  const vRef = useRef<ScrollView>(null), hRef = useRef<ScrollView>(null);
  const areaRef = useRef<View>(null);
  const desplazado = useRef({ x: 0, y: 0 });
  // punto (en mm) que debe quedar bajo los dedos o el cursor tras un pellizco
  const anclaZoom = useRef<{ xMm: number; yMm: number; px: number; py: number } | null>(null);
  const angosta = useWindowDimensions().width < 480;

  // nombre corto del modelo; dos equipos del mismo modelo se numeran para distinguirlos
  const nombres = useMemo(() => {
    const vistos = new Map<string, number>();
    const total = new Map<string, number>();
    const base = (modelId: ID) => fichas[modelId]?.modelo ?? deviceModels[modelId]?.name ?? "Equipo";
    Object.values(devices).forEach(d => total.set(base(d.modelId), (total.get(base(d.modelId)) ?? 0) + 1));
    return new Map(Object.values(devices).map(d => {
      const b = base(d.modelId);
      const n = (vistos.get(b) ?? 0) + 1;
      vistos.set(b, n);
      return [d.id, (total.get(b) ?? 0) > 1 ? `${b} ${n}` : b];
    }));
  }, [devices, deviceModels, fichas]);

  const { escena, sinLugar } = useMemo(() => {
    // las estructuras van en el orden en que están en el lienzo, de izquierda a derecha
    const lugar = (c: Container) => {
      const b = c.buildingId ? buildings[c.buildingId] : undefined;
      return [b?.x ?? c.x, b?.y ?? c.y, c.x, c.y];
    };
    const orden = (a: Container, b: Container) => {
      const la = lugar(a), lb = lugar(b);
      for (let i = 0; i < la.length; i++) if (la[i] !== lb[i]) return la[i] - lb[i];
      return 0;
    };
    const lugares = Object.values(containers).sort(orden).map(c => ({ id: c.id, estructura: estructuraDe(c), nombre: c.name }));
    // los que no tienen contenedor también van: flotan en la zona "Sin contenedor" para no perder sus cables
    const equipos = Object.values(devices).map(d => ({
      id: d.id, modeloId: d.modelId, lugarId: d.containerId && containers[d.containerId] ? d.containerId : null, nombre: nombres.get(d.id) ?? "Equipo",
      medidas: medidasDeModelo(d.modelId), posicion: d.montaje,
    }));
    return armarEscena(lugares, equipos);
  // fichas: las medidas aproximadas dependen del tipo de equipo
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [containers, buildings, devices, nombres, fichas]);

  const montajes = useMemo(() => new Map(escena.montajes.map(m => [m.id, m])), [escena]);
  const cajas = useMemo(() => new Map(escena.montajes.map(m => [m.id, cajaMontaje(escena, m)])), [escena]);
  // puertos de cada equipo en su lugar físico, en mm
  const puertos = useMemo(() => new Map(escena.montajes.map(m => {
    const ficha = fichas[m.modeloId];
    return [m.id, ficha ? puertosFisicos(ficha, cuerpoMontaje(escena, m)) : []];
  })), [escena, fichas]);
  const hallazgos = useMemo(() => validarMontajes(escena), [escena]);
  const limites = useMemo(() => limitesEscena(escena), [escena]);

  const puertoFicha = (e: Extremo) => fichas[devices[e.equipo]?.modelId]?.puertos.find(p => p.id === e.puerto);
  const conexionesCore = useMemo(() => conexionesActivas(connections, devices)
    .filter(c => fichas[devices[c.sourceDeviceId]?.modelId] && fichas[devices[c.targetDeviceId]?.modelId] && c.sourcePort && c.targetPort)
    .map(comoConexion), [connections, devices, fichas]);
  const validar = (extra: ConexionDiagrama[] = []) => validarDiagrama(Object.values(fichas),
    Object.values(devices).filter(d => fichas[d.modelId]).map(d => ({ id: d.id, modeloId: fichas[d.modelId].id, ajustes: d.ajustes })),
    [...conexionesCore, ...extra], {});
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const resultados = useMemo(() => validar(), [conexionesCore, devices, fichas]);

  // Cables del lienzo cuyos dos extremos están montados; entre dos jacks se dibuja uno solo, como en el lienzo.
  const cables = useMemo(() => {
    const ocultos = conductoresOcultos(connections, devices, fichas);
    let mismos = 0, entre = 0;
    const lista: { c: Connection; puntos: [number, number][]; largoMm: number }[] = [];
    for (const c of Object.values(connections)) {
      if (ocultos.has(c.id)) continue;
      const ma = montajes.get(c.sourceDeviceId), mb = montajes.get(c.targetDeviceId);
      const pa = ma && puertos.get(ma.id)?.find(p => p.id === c.sourcePort);
      const pb = mb && puertos.get(mb.id)?.find(p => p.id === c.targetPort);
      if (!ma || !mb || !pa || !pb) continue;
      const carril = ma.estructuraId === mb.estructuraId ? mismos++ : entre++;
      lista.push({ c, ...rutaCable(escena, { estructuraId: ma.estructuraId, puerto: pa }, { estructuraId: mb.estructuraId, puerto: pb }, carril) });
    }
    return lista;
  }, [connections, devices, fichas, montajes, puertos, escena]);
  const largoTotal = cables.reduce((s, c) => s + c.largoMm, 0);
  const ocupado = (e: Extremo) => conexionesActivas(connections, devices).some(c =>
    (c.sourceDeviceId === e.equipo && c.sourcePort === e.puerto) || (c.targetDeviceId === e.equipo && c.targetPort === e.puerto));

  const resaltado = foco ? connections[foco] : undefined;
  const extremosResaltados = resaltado ? [resaltado.sourceDeviceId, resaltado.targetDeviceId] : [];
  const fueraDeEscala = extremosResaltados.filter(id => !montajes.has(id));

  // primer toque elige el puerto; el segundo tiende el cable si las reglas no lo bloquean
  const tocarPuerto = (e: Extremo) => {
    setCableElegido(null); setPanel(null); setFoco(null);
    const marca = marcaDePuerto(devices[e.equipo], fichas[devices[e.equipo]?.modelId], e.puerto);
    if (marca) { setSeleccion(null); setMensaje(mensajeBloqueo(marca, `El puerto ${puertoFicha(e)?.nombre ?? e.puerto}`)); return; }
    if (ocupado(e)) { setSeleccion(null); setMensaje("Ese puerto ya tiene un cable: un conector recibe un solo cable."); return; }
    if (!seleccion) { setSeleccion(e); setMensaje(null); return; }
    if (seleccion.equipo === e.equipo && seleccion.puerto === e.puerto) { setSeleccion(null); return; }
    const pa = puertoFicha(seleccion), pb = puertoFicha(e);
    setSeleccion(null);
    if (!pa || !pb) return;
    const nueva: ConexionDiagrama = { id: "\u0000nueva", desde: seleccion.equipo, puertoDesde: pa.id, hacia: e.equipo, puertoHacia: pb.id };
    const resultado = validar([nueva]).get(nueva.id);
    if (resultado?.nivel === "BLOQUEO") { setMensaje(`Conexión bloqueada: ${resultado.hallazgos[0]?.mensaje ?? ""}`); return; }
    const medio = medioCable(pa, pb);
    const etiqueta = { cd: "CD", ca: "CA", utp: "UTP", fibra: "Fibra", rf: "RF" }[medio];
    const catalogo = useCatalogStore.getState();
    const cableTypeId = catalogo.cableTypes.find(t => t.label.toLowerCase() === etiqueta.toLowerCase())?.id ?? catalogo.addCableType(etiqueta).id;
    const creada = addConnection({ sourceDeviceId: seleccion.equipo, sourcePort: pa.id, targetDeviceId: e.equipo, targetPort: pb.id,
      cableTypeId, color: colorMedio(medio, pa.polaridad ?? pb.polaridad) });
    setCableElegido(creada.id);
    setMensaje(null);
  };

  // un equipo más ancho que su torre (un panel) puede salirse a la izquierda del origen
  const izquierda = Math.min(0, ...[...cajas.values()].map(c => c.x));
  const anchoMm = limites.ancho - izquierda;
  const ajuste = area.ancho > 0 && anchoMm > 0
    ? (angosta && !verTodo
      ? (area.alto - ARRIBA_PX - ABAJO_PX - 2 * MARGEN_PX) / limites.alto
      : Math.min((area.ancho - 2 * MARGEN_PX - DERECHA_PX) / anchoMm, (area.alto - ARRIBA_PX - ABAJO_PX - 2 * MARGEN_PX) / limites.alto))
    : 0.1;
  const k = zoom ?? Math.max(ESCALA_MINIMA, ajuste);
  const escala = escalaPantalla(k);
  const puertosTocables = !soloLectura && 15.9 * k >= PUERTO_MINIMO_PX;
  const ancho = anchoMm * k + 2 * MARGEN_PX + DERECHA_PX;
  const alto = limites.alto * k + ARRIBA_PX + ABAJO_PX + 2 * MARGEN_PX;
  const suelo = alto - ABAJO_PX - MARGEN_PX;
  const X = (mm: number) => MARGEN_PX + (mm - izquierda) * k;
  const Y = (mm: number) => suelo - mm * k; // y en mm crece hacia arriba desde el suelo

  // pellizco y Ctrl/⌘ + rueda: zoom solo de esta vista, hacia donde están los dedos o el cursor
  const kRef = useRef(k);
  kRef.current = k;
  const geometria = useRef({ izquierda, suelo });
  geometria.current = { izquierda, suelo };
  // En la app nativa la vista entera se dibuja a ese tamaño en un mapa de bits: se limita
  // a ~4000 px de lado (de cerca, una torre de 30 m al 5 × medía 150 000 px y cerraba la app).
  const kMaximo = Platform.OS === "web" ? 5 : Math.min(5, 4000 / Math.max(1, limites.alto, anchoMm));
  const kMaximoRef = useRef(kMaximo);
  kMaximoRef.current = kMaximo;
  const gestosZoom = useZoomGestos(areaRef, (factor, punto) => {
    const actual = kRef.current, nuevo = Math.min(Math.max(kMaximoRef.current, 0.02), Math.max(0.02, actual * factor));
    if (nuevo === actual) return;
    const cx = desplazado.current.x + punto.x, cy = desplazado.current.y + punto.y;
    anclaZoom.current = { xMm: (cx - MARGEN_PX) / actual + geometria.current.izquierda, yMm: (geometria.current.suelo - cy) / actual, px: punto.x, py: punto.y };
    setZoom(nuevo);
  }, escena.estructuras.length > 0);
  useEffect(() => {
    const ancla = anclaZoom.current;
    if (!ancla) return;
    anclaZoom.current = null;
    const x = Math.max(0, X(ancla.xMm) - ancla.px), y = Math.max(0, Y(ancla.yMm) - ancla.py);
    desplazado.current = { x, y };
    hRef.current?.scrollTo({ x, animated: false });
    vRef.current?.scrollTo({ y, animated: false });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [k]);

  // al llegar con algo resaltado, se desplaza hasta dejarlo al centro
  const centrado = useRef<string | null>(null);
  useEffect(() => {
    const clave = `${cableResaltado ?? ""}|${contenedorResaltado ?? ""}`;
    if (!area.ancho || centrado.current === clave || clave === "|") return;
    let caja: { x0: number; y0: number; x1: number; y1: number } | null = null;
    const sumar = (x0: number, y0: number, x1: number, y1: number) => {
      caja = caja ? { x0: Math.min(caja.x0, x0), y0: Math.min(caja.y0, y0), x1: Math.max(caja.x1, x1), y1: Math.max(caja.y1, y1) } : { x0, y0, x1, y1 };
    };
    const cable = cables.find(c => c.c.id === cableResaltado);
    cable?.puntos.forEach(([x, y]) => sumar(X(x), Y(y), X(x), Y(y)));
    for (const id of extremosResaltados) {
      const c = cajas.get(id);
      if (c) sumar(X(c.x), Y(c.y + c.alto), X(c.x + c.ancho), Y(c.y));
    }
    const lugar = escena.estructuras.find(e => e.id === contenedorResaltado);
    if (lugar) {
      const est = ESTRUCTURAS[lugar.estructura];
      sumar(X(lugar.xMm), Y(est.altoMm), X(lugar.xMm + est.anchoMm), suelo);
    }
    centrado.current = clave;
    if (!caja) return;
    const { x0, y0, x1, y1 } = caja as { x0: number; y0: number; x1: number; y1: number };
    setTimeout(() => {
      hRef.current?.scrollTo({ x: Math.max(0, (x0 + x1) / 2 - area.ancho / 2), animated: true });
      vRef.current?.scrollTo({ y: Math.max(0, (y0 + y1) / 2 - area.alto / 2), animated: true });
    }, 60);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [area.ancho, cableResaltado, contenedorResaltado, cables, cajas]);

  const medir = (e: LayoutChangeEvent) => setArea({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height });

  if (escena.estructuras.length === 0) return <View style={{ flex: 1, alignItems: "center", justifyContent: "center", padding: 24, backgroundColor: "#FFFFFF" }} testID="escala-real">
    <Text style={{ fontWeight: "800", color: "#111827", fontSize: 16, marginBottom: 6 }}>Aún no hay contenedores</Text>
    <Text style={{ color: "#4B5563", textAlign: "center", maxWidth: 420 }}>
      En el lienzo, crea una torre, un rack o un gabinete y mete equipos en él. Aquí se dibujan a escala real, cada uno en su lugar.
    </Text>
  </View>;

  // rótulos de los equipos a la derecha de su estructura, sin encimarse, con una guía hasta el equipo
  const rotulos = escena.estructuras.flatMap(lugar => {
    const est = ESTRUCTURAS[lugar.estructura];
    const dentro = escena.montajes.filter(m => m.estructuraId === lugar.id);
    const borde = Math.max(X(lugar.xMm + est.anchoMm), ...dentro.map(m => { const c = cajas.get(m.id)!; return X(c.x + c.ancho); })) + 12;
    const lista = dentro.map(m => {
      const c = cajas.get(m.id)!;
      return { m, desde: X(c.x + c.ancho), yEquipo: Y(c.y + c.alto / 2), x: borde, y: 0 };
    }).sort((a, b) => a.yEquipo - b.yEquipo);
    let previo = -Infinity;
    for (const r of lista) previo = r.y = Math.max(r.yEquipo, previo + RENGLON_PX);
    // si la pila de rótulos baja del suelo, se recorre hacia arriba para no tapar el nombre de la estructura
    let tope = suelo - 8;
    for (const r of [...lista].reverse()) { r.y = Math.min(r.y, tope); tope = r.y - RENGLON_PX; }
    return lista;
  });

  function abrirEquipo(m: Montaje) {
    const contenedor = m.estructuraId === ZONA_SUELTOS ? m.noCabeEn : m.estructuraId;
    if (contenedor) onAbrirContenedor(contenedor);
    else onAbrirEquipo?.(m.id);
  }
  // zona "Sin contenedor": no es estructura, abarca los equipos que flotan
  const zona = (() => {
    const dentro = escena.montajes.filter(m => m.estructuraId === ZONA_SUELTOS).map(m => cajas.get(m.id)!);
    if (!dentro.length) return null;
    const x0 = Math.min(...dentro.map(c => c.x)) - 60, x1 = Math.max(...dentro.map(c => c.x + c.ancho)) + 60;
    return { x0, x1, alto: Math.max(...dentro.map(c => c.y + c.alto)) + 60 };
  })();
  const sinContenedor = escena.montajes.filter(m => m.estructuraId === ZONA_SUELTOS && !m.noCabeEn).length;
  const elegido = cableElegido ? cables.find(c => c.c.id === cableElegido) : undefined;
  const focoDibujado = foco ? cables.find(c => c.c.id === foco) : undefined;
  const frente = escena.montajes.filter(m => extremosResaltados.includes(m.id));
  const tocarCable = (id: ID) => {
    setPanel(null);
    if (foco === id) { setCableElegido(id); return; }
    setCableElegido(null); setFoco(id);
  };

  const dibujarEquipo = (m: (typeof escena.montajes)[number]) => {
    const c = cajas.get(m.id)!;
    const contenedor = m.estructuraId === ZONA_SUELTOS ? m.noCabeEn : m.estructuraId;
    return <G key={m.id} onPress={() => abrirEquipo(m)}
      accessibilityLabel={contenedor ? `${m.nombre}: abrir su contenedor` : `${m.nombre}: sin contenedor, ver en el lienzo`}>
      <Equipo montaje={m} vista={fichas[m.modeloId]?.vista} carcasa={fichas[m.modeloId]?.frente.disposicion?.colorCarcasa}
        x={X(c.x)} y={Y(c.y + c.alto)} w={c.ancho * k} h={c.alto * k} k={k} />
      {devices[m.id]?.status && devices[m.id].status !== "operativo" ? <Rect x={X(c.x) - 3} y={Y(c.y + c.alto) - 3} width={c.ancho * k + 6}
        height={c.alto * k + 6} fill={devices[m.id].status === "retirado" ? "#F3F4F6" : "none"} fillOpacity={devices[m.id].status === "retirado" ? 0.6 : 0}
        stroke={COLOR_STATUS[devices[m.id].status]} strokeWidth={2} rx={3} strokeDasharray={devices[m.id].status === "retirado" ? "4 3" : undefined} /> : null}
      {m.noCabeEn ? <Rect x={X(c.x) - 3} y={Y(c.y + c.alto) - 3} width={c.ancho * k + 6} height={c.alto * k + 6} fill="none"
        stroke="#DC2626" strokeWidth={2} strokeDasharray="5 3" rx={3} /> : null}
      {extremosResaltados.includes(m.id)
        ? <Rect x={X(c.x) - 5} y={Y(c.y + c.alto) - 5} width={c.ancho * k + 10} height={c.alto * k + 10} fill="none" stroke={RESALTE} strokeWidth={3} rx={4} /> : null}
    </G>;
  };
  const dibujarRotulo = (r: (typeof rotulos)[number]) => <G key={`r:${r.m.id}`} onPress={() => abrirEquipo(r.m)}>
    <Polyline points={`${r.desde},${r.yEquipo} ${r.x - 6},${r.y} ${r.x - 2},${r.y}`} fill="none" stroke="#9CA3AF" strokeWidth={0.75} strokeDasharray="3 2" />
    <SvgText x={r.x} y={r.y + 4} fontSize={12} fill={extremosResaltados.includes(r.m.id) ? RESALTE : "#111827"}
      fontWeight={extremosResaltados.includes(r.m.id) ? "700" : "400"} fontFamily={LETRA}>
      {(r.m.nombre ?? r.m.id).length > 19 ? `${(r.m.nombre ?? r.m.id).slice(0, 18)}…` : r.m.nombre ?? r.m.id}
    </SvgText>
  </G>;
  const dibujarCable = ({ c, puntos }: (typeof cables)[number]) => {
    const pa = puertoFicha({ equipo: c.sourceDeviceId, puerto: c.sourcePort ?? "" });
    const pb = puertoFicha({ equipo: c.targetDeviceId, puerto: c.targetPort ?? "" });
    const color = colorDeCable(c, pa, pb);
    const linea = puntos.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ");
    const aviso = resultados.get(c.id)?.nivel === "AVISO";
    const activo = cableElegido === c.id || foco === c.id;
    // marcado o de un equipo retirado: punteado (rojo si no funciona), sin perder su color
    const fuera = !cableActivo(c, devices);
    return <G key={c.id} onPress={() => tocarCable(c.id)} testID={`escala-cable-${c.id}`}>
      <Polyline points={linea} fill="none" stroke="transparent" strokeWidth={14} />
      {activo ? <Polyline points={linea} fill="none" stroke="#93C5FD" strokeWidth={10} strokeOpacity={0.7} strokeLinejoin="round" /> : null}
      <Polyline points={linea} fill="none" stroke={color} strokeWidth={activo ? 3.5 : 2.5} strokeLinejoin="round"
        strokeDasharray={fuera ? "6 5" : undefined} strokeOpacity={fuera && c.estado?.estado !== "no-funciona" ? 0.55 : 1} />
      {c.estado?.estado === "no-funciona" ? <Polyline points={linea} fill="none" stroke="#DC2626" strokeWidth={1.4} strokeDasharray="3 8" /> : null}
      {aviso ? <Polyline points={linea} fill="none" stroke="#D97706" strokeWidth={1.2} strokeDasharray="7 5" /> : null}
    </G>;
  };
  const dibujarPuertos = (m: (typeof escena.montajes)[number]) => (puertos.get(m.id) ?? []).map(p => {
    const e = { equipo: m.id, puerto: p.id };
    const elegidoAhora = seleccion !== null && seleccion.equipo === e.equipo && seleccion.puerto === e.puerto;
    const marca = marcaDePuerto(devices[m.id], fichas[m.modeloId], p.id);
    return <PuertoDibujo key={`${m.id}:${p.id}`} p={p} X={X} Y={Y} k={k} ocupado={ocupado(e)} elegido={elegidoAhora} marca={marca?.estado}
      onPress={p.conectable && puertosTocables ? () => tocarPuerto(e) : undefined} etiqueta={`${m.nombre}, puerto ${p.nombre}`} />;
  });
  const lugarPanel = panel ? escena.estructuras.find(e => e.id === panel) : undefined;

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: "#E5E7EB", flexWrap: "wrap" }}>
        <Text style={{ fontWeight: "800", color: "#111827" }}>Escala real</Text>
        {/* en el teléfono no cabe la ayuda: el espacio queda para el total de cables y los botones */}
        {angosta ? <View style={{ flex: 1 }} /> : <Text style={{ color: "#6B7280", fontSize: 12, flex: 1 }} numberOfLines={2}>
          {`Toca un equipo para abrir su contenedor, o el nombre de la estructura para acomodar.${puertosTocables ? " Toca dos puertos RJ45 o SFP para tender un cable." : soloLectura ? "" : " Acerca (+) para tender cables."}`}
        </Text>}
        {cables.length > 0 ? <Text style={{ color: "#1E3A8A", fontSize: 12, fontWeight: "700" }} testID="escala-total">
          {`${cables.length} ${cables.length === 1 ? "cable" : "cables"} · ${textoMedida(largoTotal)}`}
        </Text> : null}
        <Boton etiqueta="Alejar" onPress={() => setZoom(Math.max(0.02, k / 1.5))}><Minus size={16} color="#1D4ED8" /></Boton>
        <Boton etiqueta="Acercar" onPress={() => setZoom(Math.min(Math.max(kMaximo, 0.02), k * 1.5))}><Plus size={16} color="#1D4ED8" /></Boton>
        <Boton etiqueta="Ver todo" onPress={() => { setZoom(null); setVerTodo(true); }}><Maximize size={16} color="#1D4ED8" /></Boton>
      </View>
      {mensaje ? <TouchableOpacity onPress={() => setMensaje(null)} style={{ padding: 8, backgroundColor: "#FEF3C7" }}>
        <Text style={{ color: "#78350F" }}>{mensaje}  Cerrar</Text>
      </TouchableOpacity> : seleccion ? <Text style={{ padding: 8, backgroundColor: "#EFF6FF", color: "#1E3A8A" }}>
        {`${nombres.get(seleccion.equipo)} · ${puertoFicha(seleccion)?.nombre ?? seleccion.puerto}: ahora toca el otro extremo.`}
      </Text> : null}
      {resaltado ? <Text style={{ padding: 8, backgroundColor: "#DBEAFE", color: "#1E3A8A" }} testID="escala-resaltado">
        {fueraDeEscala.length
          ? `Cable de ${nombres.get(resaltado.sourceDeviceId)} a ${nombres.get(resaltado.targetDeviceId)}: ${fueraDeEscala.map(id => nombres.get(id)).join(" y ")} no tiene ficha con puertos, así que aquí no se dibuja.`
          : `Cable de ${nombres.get(resaltado.sourceDeviceId)} a ${nombres.get(resaltado.targetDeviceId)}. Tócalo otra vez para ver su detalle, o toca un extremo para abrir su contenedor.`}
      </Text> : null}
      {hallazgos.length > 0 || sinLugar.length > 0 ? <Text style={{ padding: 8, backgroundColor: "#FEE2E2", color: "#7F1D1D", fontSize: 12 }} numberOfLines={3}>
        {[...hallazgos.map(h => h.mensaje), ...sinLugar.map(e => `${e.nombre} no cabe en ${escena.estructuras.find(l => l.id === e.lugarId)?.nombre}: está flotando en Sin contenedor`)].join(" · ")}
      </Text> : null}
      <View ref={areaRef} {...gestosZoom} style={{ flex: 1, touchAction: "pan-x pan-y" } as any} onLayout={medir} testID="escala-real">
        <ScrollView ref={vRef} style={{ flex: 1 }} contentContainerStyle={{ minHeight: "100%" }} scrollEventThrottle={16}
          onScroll={e => { desplazado.current.y = e.nativeEvent.contentOffset.y; }}>
          <ScrollView ref={hRef} horizontal contentContainerStyle={{ minWidth: "100%" }} scrollEventThrottle={16}
            onScroll={e => { desplazado.current.x = e.nativeEvent.contentOffset.x; }}>
            <Svg width={ancho} height={alto}>
              <Line x1={0} y1={suelo} x2={ancho} y2={suelo} stroke="#CBD5E1" strokeWidth={1} />
              {zona ? <G testID="escala-zona-sueltos">
                <Rect x={X(zona.x0)} y={Y(zona.alto)} width={(zona.x1 - zona.x0) * k} height={zona.alto * k} fill="#F8FAFC"
                  stroke="#94A3B8" strokeWidth={1.2} strokeDasharray="6 4" rx={6} />
                <SvgText x={X((zona.x0 + zona.x1) / 2)} y={suelo + 20} textAnchor="middle" fontSize={12} fontWeight="700" fill="#475569" fontFamily={LETRA}>
                  Sin contenedor
                </SvgText>
                <SvgText x={X((zona.x0 + zona.x1) / 2)} y={suelo + 36} textAnchor="middle" fontSize={11} fill="#6B7280" fontFamily={LETRA}>
                  {sinContenedor ? `flotando · ${sinContenedor} sin contenedor` : "flotando"}
                </SvgText>
              </G> : null}
              {escena.estructuras.filter(l => l.id !== ZONA_SUELTOS).map(lugar => {
                const est = ESTRUCTURAS[lugar.estructura];
                const x = X(lugar.xMm), w = est.anchoMm * k, h = est.altoMm * k, y = Y(est.altoMm);
                const faltan = sinLugar.filter(e => e.lugarId === lugar.id).length;
                return <G key={lugar.id} onPress={() => { setPanel(lugar.id); setCableElegido(null); }}>
                  {est.tipo === "torre" ? <Torre x={x} y={y} w={w} h={h} paso={500 * k} />
                    : est.tipo === "rack" ? <Rack x={x} y={y} w={w} h={h} k={k} unidades={est.unidades ?? 0} altoMm={est.altoMm} />
                    : est.tipo === "soporte" ? <Soporte x={x} y={y} w={w} h={h} k={k} />
                    : <Gabinete x={x} y={y} w={w} h={h} m={(est.margenMm ?? 0) * k} />}
                  {contenedorResaltado === lugar.id || panel === lugar.id
                    ? <Rect x={x - 6} y={y - 6} width={w + 12} height={h + 12} fill="none" stroke={RESALTE} strokeWidth={2} strokeDasharray="6 4" /> : null}
                  <SvgText x={x + w / 2} y={suelo + 20} textAnchor="middle" fontSize={12} fontWeight="700" fill="#1D4ED8" fontFamily={LETRA} textDecoration="underline">
                    {lugar.nombre ?? est.rotulo}
                  </SvgText>
                  <SvgText x={x + w / 2} y={suelo + 36} textAnchor="middle" fontSize={11} fill="#6B7280" fontFamily={LETRA}>
                    {`${est.rotulo} · ${textoMedida(est.anchoMm)} × ${textoMedida(est.altoMm)}`}
                  </SvgText>
                  {faltan ? <SvgText x={x + w / 2} y={suelo + 52} textAnchor="middle" fontSize={11} fontWeight="700" fill="#B91C1C" fontFamily={LETRA}>
                    {`${faltan} sin lugar`}
                  </SvgText> : null}
                </G>;
              })}
              {escena.montajes.map(dibujarEquipo)}
              {rotulos.map(dibujarRotulo)}
              {cables.map(dibujarCable)}
              {escena.montajes.map(dibujarPuertos)}
              {focoDibujado ? <>
                <Rect x={0} y={0} width={ancho} height={alto} fill="#FFFFFF" fillOpacity={0.78} onPress={() => setFoco(null)} testID="escala-velo" />
                <G testID="escala-al-frente">
                  {frente.map(dibujarEquipo)}
                  {rotulos.filter(r => extremosResaltados.includes(r.m.id)).map(dibujarRotulo)}
                  {dibujarCable(focoDibujado)}
                  {frente.map(dibujarPuertos)}
                </G>
              </> : null}
              <BarraEscala x={MARGEN_PX} y={ARRIBA_PX - 10} px={escala.barraPx} mm={escala.barraMm} razon={escala.razon} />
            </Svg>
          </ScrollView>
        </ScrollView>
      </View>
      {lugarPanel ? <PanelEstructura lugarId={lugarPanel.id} estructura={lugarPanel.estructura} nombre={lugarPanel.nombre ?? ""}
        montajes={escena.montajes.filter(m => m.estructuraId === lugarPanel.id)} sinLugar={sinLugar.filter(e => e.lugarId === lugarPanel.id)}
        soloLectura={soloLectura} onAbrir={() => onAbrirContenedor(lugarPanel.id)} onCerrar={() => setPanel(null)}
        hallazgos={hallazgos.flatMap(h => h.montajes)} escena={escena}
        onAviso={setMensaje} onSaldria={m => setSacar({ id: m.id, nombre: m.nombre ?? "El equipo", lugar: lugarPanel.nombre ?? ESTRUCTURAS[lugarPanel.estructura].nombre })} /> : null}
      {sacar ? <View style={pregunta} testID="escala-sacar" accessibilityRole="alert">
        <Text style={{ fontWeight: "800", color: "#111827", fontSize: 16 }}>¿Desea sacar del contenedor?</Text>
        <Text style={{ color: "#374151" }}>{`${sacar.nombre} saldría de ${sacar.lugar}. Sus cables se conservan y queda flotando en Sin contenedor.`}</Text>
        <View style={{ flexDirection: "row", gap: 8, justifyContent: "flex-end" }}>
          <BotonTexto texto="Cancelar" onPress={() => setSacar(null)} testID="escala-sacar-cancelar" />
          <BotonTexto texto="Sacar del contenedor" peligro onPress={() => { releaseDevice(sacar.id); setSacar(null); setMensaje(null); }} testID="escala-sacar-si" />
        </View>
      </View> : null}
      {elegido ? <DetalleCable cable={elegido.c} largoMm={elegido.largoMm} nombres={nombres}
        hallazgos={resultados.get(elegido.c.id)?.hallazgos.map(h => h.mensaje) ?? []}
        onQuitar={soloLectura ? undefined : () => {
          idsDelCable(connections, devices, fichas, elegido.c.id).forEach(deleteConnection);
          setCableElegido(null);
        }}
        onCerrar={() => setCableElegido(null)} /> : null}
    </View>
  );
}

function Boton({ etiqueta, onPress, children }: { etiqueta: string; onPress: () => void; children: React.ReactNode }) {
  return <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta}
    style={{ minHeight: 40, minWidth: 40, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
    {children}
  </TouchableOpacity>;
}

function BarraEscala({ x, y, px, mm, razon }: { x: number; y: number; px: number; mm: number; razon: number }) {
  return <G>
    <Rect x={x} y={y} width={px / 2} height={6} fill="#111827" />
    <Rect x={x + px / 2} y={y} width={px / 2} height={6} fill="#FFFFFF" stroke="#111827" strokeWidth={1} />
    <SvgText x={x} y={y - 4} fontSize={11} fill="#111827" fontFamily={LETRA}>0</SvgText>
    <SvgText x={x + px} y={y - 4} fontSize={11} fill="#111827" textAnchor="middle" fontFamily={LETRA}>{textoMedida(mm)}</SvgText>
    <SvgText x={x + px + 30} y={y + 7} fontSize={12} fontWeight="700" fill="#111827" fontFamily={LETRA}>{`ESC 1:${razon.toFixed(1)} (pantalla de 96 ppp)`}</SvgText>
  </G>;
}

/** Tramo de torre arriostrada visto de frente: dos montantes y celosía en zigzag. */
function Torre({ x, y, w, h, paso }: { x: number; y: number; w: number; h: number; paso: number }) {
  const puntos: string[] = [];
  for (let i = 0, d = 0; d <= h + 0.1; i++, d += paso) puntos.push(`${i % 2 ? x + w : x},${y + h - d}`);
  return <G>
    <Rect x={x} y={y} width={w} height={h} fill="transparent" />
    <Polyline points={puntos.join(" ")} fill="none" stroke={TORRE} strokeWidth={1.5} />
    <Line x1={x} y1={y} x2={x} y2={y + h} stroke={TORRE} strokeWidth={2.5} />
    <Line x1={x + w} y1={y} x2={x + w} y2={y + h} stroke={TORRE} strokeWidth={2.5} />
  </G>;
}

/** Rack de 2 postes: marco negro, hueco del riel de 19" y una marca por U. */
function Rack({ x, y, w, h, k, unidades, altoMm }: { x: number; y: number; w: number; h: number; k: number; unidades: number; altoMm: number }) {
  const hueco = ANCHO_RIEL_19_MM * k * 0.9;
  const base = (altoMm - unidades * MM_POR_U) / 2 * k;
  const marcas = k * MM_POR_U >= 4 ? Array.from({ length: unidades + 1 }, (_, i) => y + h - base - i * MM_POR_U * k) : [];
  return <G>
    <Rect x={x} y={y} width={w} height={h} fill="#111111" />
    <Rect x={x + (w - hueco) / 2} y={y + base} width={hueco} height={h - 2 * base} fill="#FFFFFF" />
    {marcas.map((my, i) => <Line key={i} x1={x + (w - hueco) / 2 - 3} y1={my} x2={x + (w - hueco) / 2} y2={my} stroke="#9CA3AF" strokeWidth={1} />)}
    {k * MM_POR_U >= 9 ? Array.from({ length: unidades }, (_, i) =>
      <SvgText key={i} x={x + 3} y={y + h - base - i * MM_POR_U * k - 2} fontSize={Math.min(9, MM_POR_U * k - 1)} fill="#9CA3AF" fontFamily={LETRA}>{i + 1}</SvgText>) : null}
  </G>;
}

/** Soporte a piso para paneles: dos patas, travesaños y riel de montaje detrás de los módulos. */
function Soporte({ x, y, w, h, k }: { x: number; y: number; w: number; h: number; k: number }) {
  const pata = Math.max(2, 50 * k);
  return <G>
    <Rect x={x} y={y} width={w} height={h} fill="transparent" />
    <Rect x={x + w * 0.15} y={y + h * 0.1} width={pata} height={h * 0.9} fill="#94A3B8" />
    <Rect x={x + w * 0.85 - pata} y={y + h * 0.1} width={pata} height={h * 0.9} fill="#94A3B8" />
    <Line x1={x} y1={y + h * 0.15} x2={x + w} y2={y + h * 0.15} stroke="#64748B" strokeWidth={2} />
    <Line x1={x} y1={y + h * 0.75} x2={x + w} y2={y + h * 0.75} stroke="#64748B" strokeWidth={2} />
  </G>;
}

function Gabinete({ x, y, w, h, m }: { x: number; y: number; w: number; h: number; m: number }) {
  return <G>
    <Rect x={x} y={y} width={w} height={h} fill="#6B7280" rx={2} />
    <Rect x={x + m} y={y + m} width={w - 2 * m} height={h - 2 * m} fill="#D1D5DB" />
  </G>;
}

/** Equipo dibujado con su medida (real o aproximada); los puertos se dibujan aparte. */
function Equipo({ montaje, vista, carcasa = "#9CA3AF", x, y, w, h, k }: {
  montaje: Montaje; vista?: string; carcasa?: string; x: number; y: number; w: number; h: number; k: number;
}) {
  const med = medidasDe(montaje);
  if (med.cara === "plato") {
    const redondo = montaje.modeloId.includes("powerbeam");
    return <G>
      {redondo ? <Circle cx={x + w / 2} cy={y + h / 2} r={w / 2} fill={carcasa} stroke="#CBD5E1" strokeWidth={1.5} />
        : <Rect x={x} y={y} width={w} height={h} rx={w * 0.12} fill={carcasa} stroke="#CBD5E1" strokeWidth={1.5} />}
      <Rect x={x + w / 2 - 25 * k} y={y + h * 0.35} width={50 * k} height={h * 0.45} rx={10 * k} fill="#FFFFFF" stroke="#E5E7EB" />
      {[0, 1, 2, 3].map(i => <Circle key={i} cx={x + w / 2 + (i - 1.5) * 22 * k} cy={y + h * 0.18} r={Math.max(1, 5 * k)} fill="#6B7280" />)}
    </G>;
  }
  if (vista === "panel-fv") {
    // celdas de 6 × 12 como en un módulo de 144 medias celdas
    return <G>
      <Rect x={x} y={y} width={w} height={h} fill="#1E3A8A" stroke="#CBD5E1" strokeWidth={1.5} />
      {[1, 2, 3, 4, 5].map(i => <Line key={`v${i}`} x1={x + (w * i) / 6} y1={y} x2={x + (w * i) / 6} y2={y + h} stroke="#3B5BA9" strokeWidth={0.75} />)}
      {Array.from({ length: 11 }, (_, i) => <Line key={`h${i}`} x1={x} y1={y + (h * (i + 1)) / 12} x2={x + w} y2={y + (h * (i + 1)) / 12} stroke="#3B5BA9" strokeWidth={0.75} />)}
    </G>;
  }
  if (med.unidadesRack) {
    // caja de 1U con orejas a lo ancho del riel; el cuerpo mide lo que dice el fabricante
    const cw = med.anchoMm * k, ch = med.altoMm * k, cx = x + (w - cw) / 2, cy = y + (h - ch) / 2;
    return <G>
      <Rect x={x} y={cy} width={w} height={ch} fill="#9CA3AF" />
      <Rect x={cx} y={cy} width={cw} height={ch} fill={carcasa} />
    </G>;
  }
  // en charola de rack la caja abarca U completas: el equipo se asienta abajo
  const ch = Math.min(h, med.altoMm * k);
  return <G>
    <Rect x={x} y={y + h - ch} width={w} height={ch} fill={carcasa} stroke="#374151" strokeWidth={1} rx={2}
      strokeDasharray={med.fuente.startsWith("aprox.") ? "4 2" : undefined} />
    {med.cara === "frente" ? null
      : <Rect x={x + w * 0.35} y={y + h - ch + ch * 0.3} width={w * 0.3} height={ch * 0.25} fill="#2563EB" />}
  </G>;
}

/** Conector en su lugar y tamaño real; los que admiten cable se pueden tocar. */
function PuertoDibujo({ p, X, Y, k, ocupado, elegido, onPress, etiqueta, marca }: {
  p: PuertoFisico; X: (mm: number) => number; Y: (mm: number) => number; k: number;
  ocupado: boolean; elegido: boolean; onPress?: () => void; etiqueta: string; marca?: "no-funciona" | "deshabilitado";
}) {
  const x = X(p.x), y = Y(p.y + p.alto), w = Math.max(2, p.ancho * k), h = Math.max(2, p.alto * k);
  // área de toque mínima de ~12 px aunque el conector se vea diminuto
  const toque = Math.max(0, 12 - Math.min(w, h)) / 2;
  return <G onPress={onPress} accessibilityLabel={etiqueta}>
    {onPress ? <Rect x={x - toque} y={y - toque} width={w + 2 * toque} height={h + 2 * toque} fill="transparent" /> : null}
    <Rect x={x} y={y} width={w} height={h} fill={p.familia === "DC-JACK" || p.familia === "TERMINAL" ? "#111827" : "#1F2937"}
      stroke={elegido ? "#2563EB" : ocupado ? "#16A34A" : onPress ? "#CBD5E1" : "#6B7280"} strokeWidth={elegido ? 2.5 : ocupado ? 1.5 : 0.75} />
    {marca === "no-funciona" ? <>
      <Rect x={x} y={y} width={w} height={h} fill="#DC2626" fillOpacity={0.55} stroke="#DC2626" strokeWidth={1.5} />
      <Line x1={x} y1={y} x2={x + w} y2={y + h} stroke="#FFFFFF" strokeWidth={1.2} />
      <Line x1={x + w} y1={y} x2={x} y2={y + h} stroke="#FFFFFF" strokeWidth={1.2} />
    </> : marca === "deshabilitado"
      ? <Rect x={x} y={y} width={w} height={h} fill="#9CA3AF" fillOpacity={0.8} stroke="#6B7280" strokeWidth={1} strokeDasharray="2 2" /> : null}
  </G>;
}

const COLOR_STATUS: Record<string, string> = { falla: "#DC2626", mantenimiento: "#D97706", retirado: "#9CA3AF", operativo: "#16A34A" };

/** En el móvil la tarjeta sube para no quedar bajo el botón Más. */
const useAbajo = () => (useWindowDimensions().width <= 600 ? ALTO_BOTON_MAS : 12);

// confirmación sobre la hoja, arriba y al centro: no la tapa el panel de la estructura ni el botón Más
const pregunta = { position: "absolute" as const, top: 56, left: 12, right: 12, marginHorizontal: "auto" as const, maxWidth: 440, padding: 14, gap: 8,
  borderRadius: 10, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1", shadowColor: "#000", shadowOpacity: 0.15, shadowRadius: 12 };
const tarjeta = { position: "absolute" as const, left: 12, right: 12, bottom: 12, padding: 12, gap: 4, borderRadius: 8, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1" };

function BotonTexto({ texto, onPress, peligro, testID }: { texto: string; onPress: () => void; peligro?: boolean; testID?: string }) {
  return <TouchableOpacity onPress={onPress} accessibilityRole="button" testID={testID}
    style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: peligro ? "#FCA5A5" : "#E5E7EB" }}>
    <Text style={{ color: peligro ? "#B91C1C" : "#1E3A5F", fontWeight: "700", fontSize: 12 }}>{texto}</Text>
  </TouchableOpacity>;
}

function Flecha({ etiqueta, onPress, children }: { etiqueta: string; onPress: () => void; children: React.ReactNode }) {
  return <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={etiqueta}
    style={{ minWidth: 36, minHeight: 36, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
    {children}
  </TouchableOpacity>;
}

/** Estructura elegida: su modelo, y el lugar de cada equipo con flechas para moverlo. */
function PanelEstructura({ lugarId, estructura, nombre, montajes, sinLugar, hallazgos, soloLectura, onAbrir, onCerrar, escena, onAviso, onSaldria }: {
  lugarId: ID; estructura: string; nombre: string; montajes: Montaje[]; sinLugar: { id: string; nombre: string; medidas: { anchoMm: number; altoMm: number } }[];
  hallazgos: string[]; soloLectura: boolean; onAbrir: () => void; onCerrar: () => void;
  escena: Escena; onAviso: (texto: string | null) => void; onSaldria: (m: Montaje) => void;
}) {
  const updateContainer = useDataStore(s => s.updateContainer);
  const fijarMontajes = useDataStore(s => s.fijarMontajes);
  const est = ESTRUCTURAS[estructura];
  const opciones = Object.values(ESTRUCTURAS).filter(o => o.tipo !== "zona");
  // en pantalla ancha va a un lado para no tapar la estructura que se está acomodando
  const ancha = useWindowDimensions().width >= 900;
  // mover uno guarda también el lugar de los que se acomodaron solos, para que no se reacomoden
  // nunca deja un estado inválido: si toca a otro intercambian lugares; si se saldría, se pregunta
  const mover = (m: Montaje, dx: number, dy: number) => {
    const r = moverMontaje(escena, m.id, { dx, dy });
    if (r.tipo === "saldria") { onSaldria(m); return; }
    if (r.tipo === "bloqueado") { onAviso(r.mensaje); return; }
    onAviso(r.tipo === "intercambio" ? `${m.nombre} y ${montajes.find(o => o.id === r.con)?.nombre ?? "el otro equipo"} intercambiaron lugares.` : null);
    fijarMontajes({ ...Object.fromEntries(montajes.map(o => [o.id, o.posicion])), ...r.posiciones });
  };
  const abajo = useAbajo();
  return <View style={[tarjeta, ancha ? { left: undefined, top: 12, width: 400 } : { maxHeight: "50%", bottom: abajo }]} testID="escala-panel">
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text style={{ fontWeight: "800", color: "#111827", flex: 1 }} numberOfLines={1}>{`${nombre} · ${est.nombre}`}</Text>
      <BotonTexto texto="Abrir contenedor" onPress={onAbrir} testID="escala-abrir" />
      <BotonTexto texto="Cerrar" onPress={onCerrar} />
    </View>
    {soloLectura ? null : <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {opciones.map(o => <TouchableOpacity key={o.id} onPress={() => updateContainer(lugarId, { estructura: o.id })} accessibilityRole="button"
        accessibilityState={{ selected: o.id === estructura }}
        style={{ paddingHorizontal: 10, minHeight: 32, justifyContent: "center", borderRadius: 999, borderWidth: 1,
          borderColor: o.id === estructura ? "#1D4ED8" : "#E5E7EB", backgroundColor: o.id === estructura ? "#DBEAFE" : "#FFFFFF" }}>
        <Text style={{ fontSize: 12, fontWeight: "700", color: o.id === estructura ? "#1D4ED8" : "#374151" }}>{o.rotulo}</Text>
      </TouchableOpacity>)}
    </View>}
    <ScrollView style={{ flexGrow: 0 }}>
      {montajes.map(m => {
        const med = medidasDe(m);
        return <View key={m.id} style={{ flexDirection: "row", alignItems: "center", gap: 6, paddingVertical: 4, borderTopWidth: 1, borderTopColor: "#F3F4F6" }}>
          <View style={{ flex: 1 }}>
            <Text style={{ fontWeight: "700", color: hallazgos.includes(m.id) ? "#B91C1C" : "#111827", fontSize: 13 }} numberOfLines={1}>{m.nombre}</Text>
            <Text style={{ color: "#6B7280", fontSize: 11 }} numberOfLines={1}>
              {`${textoPosicion(m.posicion)} · ${textoMedida(med.anchoMm)} × ${textoMedida(med.altoMm)}${med.fuente.startsWith("aprox.") ? " (aprox.)" : ""}`}
            </Text>
          </View>
          {soloLectura ? null : "xMm" in m.posicion ? <>
            <Flecha etiqueta={`Mover ${m.nombre} a la izquierda`} onPress={() => mover(m, -1, 0)}><ArrowLeft size={15} color="#374151" /></Flecha>
            <Flecha etiqueta={`Mover ${m.nombre} a la derecha`} onPress={() => mover(m, 1, 0)}><ArrowRight size={15} color="#374151" /></Flecha>
            <Flecha etiqueta={`Subir ${m.nombre}`} onPress={() => mover(m, 0, 1)}><ArrowUp size={15} color="#374151" /></Flecha>
            <Flecha etiqueta={`Bajar ${m.nombre}`} onPress={() => mover(m, 0, -1)}><ArrowDown size={15} color="#374151" /></Flecha>
          </> : <>
            <Flecha etiqueta={`Subir ${m.nombre}`} onPress={() => mover(m, 0, 1)}><ArrowUp size={15} color="#374151" /></Flecha>
            <Flecha etiqueta={`Bajar ${m.nombre}`} onPress={() => mover(m, 0, -1)}><ArrowDown size={15} color="#374151" /></Flecha>
          </>}
        </View>;
      })}
      {sinLugar.map(e => <Text key={e.id} style={{ color: "#B91C1C", fontSize: 12, paddingVertical: 4 }}>
        {`${e.nombre} (${textoMedida(e.medidas.anchoMm)} × ${textoMedida(e.medidas.altoMm)}) no cabe y está flotando: elige otra estructura o sácalo del contenedor.`}
      </Text>)}
    </ScrollView>
  </View>;
}

function DetalleCable({ cable, largoMm, nombres, hallazgos, onQuitar, onCerrar }: {
  cable: Connection; largoMm: number; nombres: Map<ID, string>; hallazgos: string[]; onQuitar?: () => void; onCerrar: () => void;
}) {
  const fichas = useCatalogStore(s => s.fichas);
  const devices = useDataStore(s => s.devices);
  const puerto = (equipo: ID, id?: string) => fichas[devices[equipo]?.modelId]?.puertos.find(p => p.id === id);
  const pa = puerto(cable.sourceDeviceId, cable.sourcePort), pb = puerto(cable.targetDeviceId, cable.targetPort);
  const abajo = useAbajo();
  return <View style={[tarjeta, { bottom: abajo }]} testID="escala-detalle-cable">
    <Text style={{ fontWeight: "800", color: "#111827" }}>{pa && pb ? describirCable(pa, pb) : "Cable"}</Text>
    <Text style={{ color: "#334155", fontSize: 12, fontFamily: "monospace" }}>
      {`${nombres.get(cable.sourceDeviceId)} ${pa?.nombre ?? cable.sourcePort} → ${nombres.get(cable.targetDeviceId)} ${pb?.nombre ?? cable.targetPort}`}
    </Text>
    <Text style={{ color: "#334155", fontSize: 12 }}>{`Largo aproximado: ${textoMedida(largoMm)} (recorrido + 10 % de holgura)`}</Text>
    {hallazgos.map(h => <Text key={h} style={{ color: "#92400E", fontSize: 11 }}>{h}</Text>)}
    <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
      {onQuitar ? <TouchableOpacity onPress={onQuitar} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "#FCA5A5" }}>
        <Trash2 size={13} color="#B91C1C" /><Text style={{ color: "#B91C1C", fontWeight: "700", fontSize: 12 }}>Quitar cable</Text>
      </TouchableOpacity> : null}
      <BotonTexto texto="Cerrar" onPress={onCerrar} />
    </View>
  </View>;
}
