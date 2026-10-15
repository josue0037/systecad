import React, { useRef, type MutableRefObject } from "react";
import { View, StyleSheet, PanResponder, GestureResponderEvent, Animated } from "react-native";
import Svg, { Path, Defs, Marker, Circle } from "react-native-svg";
import { useLocatePulse } from "../utils/useLocatePulse";
import { Connection } from "../types";
import { colorMedio, medioCable, type FichaModelo, type Resultado } from '@compuzells/core';

interface NodePos {
  x: number;
  y: number;
}

interface Props {
  connections: Connection[];
  getDevicePos: (deviceId: string) => NodePos | null;
  getPortAnchor?: (deviceId: string, portId: string) => NodePos | null;
  getPort?: (deviceId: string, portId: string) => FichaModelo['puertos'][number] | undefined;
  resultados?: Map<string, Resultado>;
  width: number;
  height: number;
  /** esquina superior-izquierda del lienzo en coordenadas de ventana/pantalla.
   *  Permite convertir pageX/pageY de un gesto en posición del lienzo. */
  canvasOrigin: { x: number; y: number };
/** tap sobre un trazo → abrir su edición */
  onPressConnection?: (id: string) => void;
  /** trazo a resaltar (elegido desde el panel lateral): dibuja el recorrido
   *  en azul con una animación de trazo sobre el trazo normal */
  highlight?: string | null;
  highlightNonce?: number;
  zoom?: number;
  /** El lienzo pregunta aquí qué cable hay bajo un punto (en el ejemplo los edificios quedan encima de los cables). */
  buscarCable?: MutableRefObject<((p: NodePos, preferido?: string | null) => string | null) | null>;
}



const ANCHOR = { x: 40, y: 30 };
const HIT = 14; // grosor del área táctil alrededor del trazo
const TAP_MOVE = 8; // si el dedo se mueve menos que esto, es un tap
const SAMPLES = 24; // puntos usados para detectar el toque sobre la curva

function clamp(v: number, lo: number, hi: number) {
  return Math.max(lo, Math.min(hi, v));
}

/** Curvas suaves automáticas (cúbica de Bézier) entre dos nodos, como en
 *  Miro / Node-RED / Blender: cada trazo usa el punto inicial, el final y
 *  dos puntos de control *intermedios* calculados en automático. Los
 *  controles se alinean con la dirección dominante (horizontal o vertical)
 *  y su "tensión" K crece con la distancia entre los extremos, así el
 *  recorrido queda natural: unos cuantos puntos lejos → curva amplia;
 *  nodos cercanos → curva suave y discreta. */
function bezierControls(a: NodePos, b: NodePos): { c1: NodePos; c2: NodePos } {
  const dx = b.x - a.x;
  const dy = b.y - a.y;
  if (Math.abs(dx) >= Math.abs(dy)) {
    const k = clamp(Math.abs(dx) * 0.45, 36, 220) * (dx > 0 ? 1 : -1);
    return {
      c1: { x: a.x + k, y: a.y },
      c2: { x: b.x - k, y: b.y },
    };
  }
  const k = clamp(Math.abs(dy) * 0.45, 36, 220) * (dy > 0 ? 1 : -1);
  return {
    c1: { x: a.x, y: a.y + k },
    c2: { x: b.x, y: b.y - k },
  };
}

function cubicAt(t: number, p0: NodePos, p1: NodePos, p2: NodePos, p3: NodePos): NodePos {
  const u = 1 - t;
  return {
    x: u * u * u * p0.x + 3 * u * u * t * p1.x + 3 * u * t * t * p2.x + t * t * t * p3.x,
    y: u * u * u * p0.y + 3 * u * u * t * p1.y + 3 * u * t * t * p2.y + t * t * t * p3.y,
  };
}

function sampleCurve(a: NodePos, c1: NodePos, c2: NodePos, b: NodePos): NodePos[] {
  const pts: NodePos[] = [];
  for (let i = 0; i <= SAMPLES; i++) pts.push(cubicAt(i / SAMPLES, a, c1, c2, b));
  return pts;
}

/** Trazo de resaltado de una conexión: pinta de nuevo el recorrido en azul,
 *  con una animación de trazo en bucle mientras el padre mantenga el destello. */
function PulsePath({ d, width, height }: { d: string; width: number; height: number }) {
  const { opacity } = useLocatePulse();
  return (
    <Animated.View testID="connection-locator" pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <Svg width={width} height={height}>
        <Path d={d} fill="none" stroke="#93C5FD" strokeWidth={14} strokeOpacity={0.4} strokeLinecap="round" />
        <Path d={d} fill="none" stroke="#2563EB" strokeWidth={5} strokeLinecap="round" />
        <Path d={d} fill="none" stroke="#EFF6FF" strokeWidth={1.5} strokeLinecap="round" />
      </Svg>
    </Animated.View>
  );
}

/** Detecta si el punto p está a menos de HIT px de la curva muestreada. */
function nearestLineId(p: NodePos, lines: { connectionId: string; pts: NodePos[] }[], preferido?: string | null): string | null {
  let best: string | null = null;
  let bestD = HIT;
  for (const line of lines) {
    // dos cables paralelos (+ y −) quedan a pocos px: el que ya está resaltado gana
    if (line.connectionId === preferido && line.pts.some(q => Math.hypot(p.x - q.x, p.y - q.y) <= HIT)) return preferido;
    for (const q of line.pts) {
      const d = Math.hypot(p.x - q.x, p.y - q.y);
      if (d <= bestD) {
        best = line.connectionId;
        bestD = d;
      }
    }
    // también el tramo final → ahorra muestras cerca de la flecha
  }
  return best;
}

/** Dibuja las conexiones como curvas suaves automáticas (Bézier cúbica).
 *
 *  El recorrido se genera SOLO con los extremos y dos puntos de control:
 *  no hay vértices manuales que mover. Tocar un trazo abre su formulario
 *  para editar atributos. El arte va en un <Svg> sin eventos, con una capa
 *  transparente encima que solo reacciona al tacto cerca de un trazo. */
export default function ConnectionsLayer({
  connections,
  getDevicePos,
  getPortAnchor,
  getPort,
  resultados,
  width,
  height,
  canvasOrigin,
  onPressConnection,
  highlight,
  highlightNonce,
  zoom = 1,
  buscarCable,
}: Props) {
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  const canvasOriginRef = useRef(canvasOrigin);
  canvasOriginRef.current = canvasOrigin;
  const onPressRef = useRef(onPressConnection);
  onPressRef.current = onPressConnection;

  const toCanvas = (e: GestureResponderEvent) => ({
    x: (e.nativeEvent.pageX - canvasOriginRef.current.x) / zoomRef.current,
    y: (e.nativeEvent.pageY - canvasOriginRef.current.y) / zoomRef.current,
  });

  // --- geometría derivada: path + curva muestreada por conexión ---
  const lines: { connectionId: string; pts: NodePos[] }[] = [];
  const art: { c: Connection; d: string; color: string; aviso: boolean; bloqueo: boolean }[] = [];
  for (const c of connections) {
    const aRaw = getDevicePos(c.sourceDeviceId);
    const bRaw = getDevicePos(c.targetDeviceId);
    if (!aRaw || !bRaw) continue;
    const A: NodePos = (c.sourcePort ? getPortAnchor?.(c.sourceDeviceId, c.sourcePort) : null)
      ?? { x: aRaw.x + ANCHOR.x, y: aRaw.y + ANCHOR.y };
    const B: NodePos = (c.targetPort ? getPortAnchor?.(c.targetDeviceId, c.targetPort) : null)
      ?? { x: bRaw.x + ANCHOR.x, y: bRaw.y + ANCHOR.y };
    const pA = c.sourcePort ? getPort?.(c.sourceDeviceId, c.sourcePort) : undefined;
    const pB = c.targetPort ? getPort?.(c.targetDeviceId, c.targetPort) : undefined;
    const nivel = resultados?.get(c.id)?.nivel;
    const base = pA && pB ? colorMedio(medioCable(pA, pB), pA.polaridad ?? pB.polaridad) : c.color || '#374151';
    const color = nivel === 'BLOQUEO' ? '#DC2626' : base;
    const { c1, c2 } = bezierControls(A, B);
    const d = `M ${A.x},${A.y} C ${c1.x},${c1.y} ${c2.x},${c2.y} ${B.x},${B.y}`;
    art.push({ c, d, color, aviso: nivel === 'AVISO', bloqueo: nivel === 'BLOQUEO' });
    lines.push({ connectionId: c.id, pts: sampleCurve(A, c1, c2, B) });
  }
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const resaltadoRef = useRef(highlight);
  resaltadoRef.current = highlight;
  if (buscarCable) buscarCable.current = (p, preferido) => nearestLineId(p, linesRef.current, preferido);

  const gesture = useRef<{ connectionId: string; start: NodePos; active: boolean } | null>(null);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) => nearestLineId(toCanvas(evt), linesRef.current) !== null,
      onPanResponderGrant: (evt) => {
        const p = toCanvas(evt);
        const id = nearestLineId(p, linesRef.current, resaltadoRef.current);
        gesture.current = id ? { connectionId: id, start: p, active: false } : null;
      },
      onPanResponderMove: (evt) => {
        const g = gesture.current;
        if (!g) return;
        const p = toCanvas(evt);
        if (Math.hypot(p.x - g.start.x, p.y - g.start.y) >= TAP_MOVE) g.active = true;
      },
      onPanResponderRelease: () => {
        const g = gesture.current;
        gesture.current = null;
        if (!g || g.active) return;
        onPressRef.current?.(g.connectionId);
      },
      onPanResponderTerminate: () => {
        gesture.current = null;
      },
    })
  ).current;

  return (
    <View style={StyleSheet.absoluteFill}>
      <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={width} height={height}>
        <Defs>
          {art.map(({ c, color }) => (
            <Marker
              key={`arrow-${c.id}`}
              id={`arrow-${c.id}`}
              markerUnits="userSpaceOnUse"
              markerWidth={12}
              markerHeight={12}
              viewBox="0 0 12 12"
              refX={10}
              refY={6}
              orient="auto"
            >
              <Path d="M2,2 L10,6 L2,10 Z" fill={color} />
            </Marker>
          ))}
        </Defs>
{art.map(({ c, d, color, aviso, bloqueo }) => (
          <React.Fragment key={c.id}>{bloqueo && <Path d={d} fill="none" stroke="#FFFFFF" strokeWidth={7} strokeLinecap="round" />}
          <Path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={bloqueo ? 4 : 3}
            strokeDasharray={bloqueo ? '7 6' : undefined}
            strokeLinecap="round"
            markerEnd={`url(#arrow-${c.id})`}
          />
          {aviso && <Path d={d} fill="none" stroke="#D97706" strokeWidth={1.5} strokeDasharray="7 5" />}
          </React.Fragment>
        ))}
      </Svg>

      {highlight && art.some(({ c }) => c.id === highlight) && (
        <PulsePath key={highlightNonce} d={art.find(({ c }) => c.id === highlight)!.d} width={width} height={height} />
      )}

      {/* capa de tacto: solo reacciona cerca de un trazo (tap → editar) */}
      <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} />
    </View>
  );
}

/** Puntos decorativos de conexión visibles sobre los cuerpos de los equipos. */
export function ConnectionTerminalsLayer({
  connections, getPortAnchor, getPort, resultados, width, height, selectedConnectionId, pending,
}: Pick<Props, 'connections' | 'getPortAnchor' | 'getPort' | 'resultados' | 'width' | 'height'> & {
  selectedConnectionId?: string | null;
  pending?: { deviceId: string; portId: string } | null;
}) {
  const puntos: { id: string; x: number; y: number; color: string }[] = [];
  for (const c of connections) {
    if (!c.sourcePort || !c.targetPort) continue;
    const a = getPortAnchor?.(c.sourceDeviceId, c.sourcePort);
    const b = getPortAnchor?.(c.targetDeviceId, c.targetPort);
    const pA = getPort?.(c.sourceDeviceId, c.sourcePort);
    const pB = getPort?.(c.targetDeviceId, c.targetPort);
    const nivel = resultados?.get(c.id)?.nivel;
    const base = pA && pB ? colorMedio(medioCable(pA, pB), pA.polaridad ?? pB.polaridad) : c.color || '#374151';
    const color = nivel === 'BLOQUEO' ? '#DC2626' : base;
    if (a) puntos.push({ id: `${c.id}:origen`, ...a, color });
    if (b) puntos.push({ id: `${c.id}:destino`, ...b, color });
  }
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 3, elevation: 3 }]}>
    <Svg width={width} height={height}>
      {puntos.map(p => <React.Fragment key={p.id}>
        {(selectedConnectionId && p.id.startsWith(`${selectedConnectionId}:`)) && <Circle cx={p.x} cy={p.y} r={11} fill="none" stroke="#2563EB" strokeWidth={3} />}
        <Circle cx={p.x} cy={p.y} r={5} fill="#FFF" />
        <Circle cx={p.x} cy={p.y} r={3} fill={p.color} />
      </React.Fragment>)}
      {pending && (() => {
        const p = getPortAnchor?.(pending.deviceId, pending.portId);
        return p ? <React.Fragment>
          <Circle cx={p.x} cy={p.y} r={12} fill="none" stroke="#2563EB" strokeWidth={3} />
          <Circle cx={p.x} cy={p.y} r={5} fill="#2563EB" />
        </React.Fragment> : null;
      })()}
    </Svg>
  </View>;
}
