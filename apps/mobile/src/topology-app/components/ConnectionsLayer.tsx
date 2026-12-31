import React, { useRef, type MutableRefObject } from "react";
import { View, StyleSheet, PanResponder, GestureResponderEvent, Animated } from "react-native";
import { Path, Circle, Text as SvgText } from "react-native-svg";
import SvgLienzo from "./SvgLienzo";
import { useLocatePulse } from "../utils/useLocatePulse";
import { grosorEnPantalla } from "../utils/nivelDetalle";
import { Connection } from "../types";
import { colorDeCable } from "../utils/colorCable";
import type { SituacionCable } from "../utils/estados";
import { medioCable, muestrearRuta, rutasOrtogonales, trazoRuta, type FichaModelo, type Resultado } from '@compuzells/core';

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
  /** Estado de campo del cable: marcado, de un equipo retirado o en un puerto que no funciona. */
  situacion?: (c: Connection) => SituacionCable | undefined;
  /** Color de un halo bajo el cable (al comparar versiones: verde si se agrega, rojo si se quita, ámbar si cambia). */
  realce?: (c: Connection) => string | undefined;
}



const ANCHOR = { x: 40, y: 30 };

/** Flecha al final del cable, dibujada como triángulo propio. Antes era un <Marker> con
 *  orient="auto": en Android, react-native-svg calcula su ángulo con el tramo anterior y,
 *  si el trazo tiene tramos de largo cero (dos puntos iguales, o un cable cuyos extremos
 *  coinciden), lee un punto nulo y la app se cierra (NullPointerException en
 *  RNSVGMarkerPosition.SlopeAngleRadians). Aquí el ángulo sale del último tramo con largo. */
export function puntaFlecha(puntos: NodePos[], g = 1): string | null {
  const fin = puntos[puntos.length - 1];
  if (!fin) return null;
  for (let i = puntos.length - 2; i >= 0; i--) {
    const dx = fin.x - puntos[i].x, dy = fin.y - puntos[i].y, largo = Math.hypot(dx, dy);
    if (!(largo > 0.01) || !Number.isFinite(largo)) continue;
    const ux = dx / largo, uy = dy / largo, base = { x: fin.x - 8 * g * ux, y: fin.y - 8 * g * uy };
    const r = (n: number) => Math.round(n * 100) / 100;
    return `M ${r(base.x - 4 * g * uy)},${r(base.y + 4 * g * ux)} L ${r(fin.x)},${r(fin.y)} L ${r(base.x + 4 * g * uy)},${r(base.y - 4 * g * ux)} Z`;
  }
  return null;
}
const HIT = 14; // grosor del área táctil alrededor del trazo
const TAP_MOVE = 8; // si el dedo se mueve menos que esto, es un tap
/** Trazo de resaltado de una conexión: pinta de nuevo el recorrido en azul,
 *  con una animación de trazo en bucle mientras el padre mantenga el destello. */
function PulsePath({ d, width, height, g = 1 }: { d: string; width: number; height: number; g?: number }) {
  const { opacity } = useLocatePulse();
  return (
    <Animated.View testID="connection-locator" pointerEvents="none" style={[StyleSheet.absoluteFill, { opacity }]}>
      <SvgLienzo width={width} height={height}>
        <Path d={d} fill="none" stroke="#93C5FD" strokeWidth={14 * g} strokeOpacity={0.4} strokeLinecap="round" />
        <Path d={d} fill="none" stroke="#2563EB" strokeWidth={5 * g} strokeLinecap="round" />
        <Path d={d} fill="none" stroke="#EFF6FF" strokeWidth={1.5 * g} strokeLinecap="round" />
      </SvgLienzo>
    </Animated.View>
  );
}

/** Detecta si el punto p está a menos de HIT px del recorrido muestreado. */
function nearestLineId(p: NodePos, lines: { connectionId: string; pts: NodePos[] }[], preferido?: string | null, hit = HIT): string | null {
  let best: string | null = null;
  let bestD = hit;
  for (const line of lines) {
    // dos cables paralelos (+ y −) quedan a pocos px: el que ya está resaltado gana
    if (line.connectionId === preferido && line.pts.some(q => Math.hypot(p.x - q.x, p.y - q.y) <= hit)) return preferido;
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

/** Dibuja las conexiones ordenadas: tramos rectos en ángulo recto, con los
 *  cables que irían encimados separados en carriles (como en la vista a
 *  escala real). El recorrido sale solo de los extremos: no hay vértices
 *  manuales que mover. Tocar un trazo abre su formulario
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
  situacion,
  realce,
}: Props) {
  const zoomRef = useRef(zoom);
  zoomRef.current = zoom;
  // al alejar, el cable mide al menos 2.5 px en pantalla y su área de toque unos 9 px a cada lado
  const g = grosorEnPantalla(3, zoom, 2.5) / 3;
  const hitRef = useRef(HIT);
  hitRef.current = Math.max(HIT, 9 / zoom);
  const canvasOriginRef = useRef(canvasOrigin);
  canvasOriginRef.current = canvasOrigin;
  const onPressRef = useRef(onPressConnection);
  onPressRef.current = onPressConnection;

  const toCanvas = (e: GestureResponderEvent) => ({
    x: (e.nativeEvent.pageX - canvasOriginRef.current.x) / zoomRef.current,
    y: (e.nativeEvent.pageY - canvasOriginRef.current.y) / zoomRef.current,
  });

  // --- geometría derivada: extremos, ruta en ángulo recto y puntos para el toque ---
  const lines: { connectionId: string; pts: NodePos[] }[] = [];
  const art: { c: Connection; d: string; punta: string | null; color: string; aviso: boolean; bloqueo: boolean; polo?: { x: number; y: number; signo: string };
    estado?: SituacionCable; medio?: NodePos }[] = [];
  const trazos: { c: Connection; A: NodePos; B: NodePos; color: string; aviso: boolean; bloqueo: boolean; signo?: string }[] = [];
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
    const base = colorDeCable(c, pA, pB);
    const color = nivel === 'BLOQUEO' ? '#DC2626' : base;
    // con el color cambiado a mano, el polo ya no se lee por el color: se escribe sobre el cable
    const polaridad = c.colorManual && pA && pB && medioCable(pA, pB) === 'cd' ? pA.polaridad ?? pB.polaridad : undefined;
    trazos.push({ c, A, B, color, aviso: nivel === 'AVISO', bloqueo: nivel === 'BLOQUEO', signo: polaridad ? (polaridad === '+' ? '+' : '−') : undefined });
  }
  const rutas = rutasOrtogonales(trazos.map(t => ({ id: t.c.id, a: t.A, b: t.B })));
  trazos.forEach(({ c, color, aviso, bloqueo, signo }, i) => {
    const pts = muestrearRuta(rutas[i].puntos);
    const medio = pts[Math.floor(pts.length / 2)];
    const estado = situacion?.(c);
    // el +/− se corre a un lado cuando a la mitad va la marca del estado
    const polo = signo && medio ? { x: estado && estado !== 'puerto-roto' ? medio.x + 20 * g : medio.x, y: medio.y, signo } : undefined;
    art.push({ c, d: trazoRuta(rutas[i].puntos), punta: puntaFlecha(rutas[i].puntos, g), color, aviso, bloqueo, polo, estado, medio });
    lines.push({ connectionId: c.id, pts });
  });
  const linesRef = useRef(lines);
  linesRef.current = lines;
  const resaltadoRef = useRef(highlight);
  resaltadoRef.current = highlight;
  if (buscarCable) buscarCable.current = (p, preferido) => nearestLineId(p, linesRef.current, preferido, hitRef.current);

  const gesture = useRef<{ connectionId: string; start: NodePos; active: boolean } | null>(null);

  const panResponder = useRef(
    PanResponder.create({
      onStartShouldSetPanResponder: (evt) => nearestLineId(toCanvas(evt), linesRef.current, null, hitRef.current) !== null,
      onPanResponderGrant: (evt) => {
        const p = toCanvas(evt);
        const id = nearestLineId(p, linesRef.current, resaltadoRef.current, hitRef.current);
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
      <SvgLienzo width={width} height={height}>
{art.map(({ c, d, punta, color, aviso, bloqueo, polo, estado, medio }) => {
          // marcado o retirado: punteado con su color real; deshabilitado y retirado, además, tenue
          const fuera = estado === 'no-funciona' || estado === 'deshabilitado' || estado === 'retirado';
          const halo = realce?.(c);
          return <React.Fragment key={c.id}>{halo && <Path d={d} fill="none" stroke={halo} strokeWidth={11 * g} strokeOpacity={0.45} strokeLinecap="round" strokeLinejoin="round" />}
          {bloqueo && <Path d={d} fill="none" stroke="#FFFFFF" strokeWidth={7 * g} strokeLinecap="round" />}
          <Path
            d={d}
            fill="none"
            stroke={color}
            strokeWidth={(bloqueo ? 4 : 3) * g}
            strokeDasharray={bloqueo || fuera ? `${7 * g} ${6 * g}` : undefined}
            strokeOpacity={estado === 'deshabilitado' || estado === 'retirado' ? 0.5 : 1}
            strokeLinecap="round"
            strokeLinejoin="round"
          />
          {punta && <Path d={punta} fill={color} fillOpacity={estado === 'deshabilitado' || estado === 'retirado' ? 0.5 : 1} />}
          {aviso && <Path d={d} fill="none" stroke="#D97706" strokeWidth={1.5 * g} strokeDasharray={`${7 * g} ${5 * g}`} />}
          {(estado === 'no-funciona' || estado === 'puerto-roto') && <Path d={d} fill="none" stroke="#DC2626" strokeWidth={1.5 * g} strokeDasharray={`${3 * g} ${9 * g}`} />}
          {fuera && medio && <React.Fragment>
            <Circle cx={medio.x} cy={medio.y} r={9 * g} fill={estado === 'no-funciona' ? '#DC2626' : '#6B7280'} stroke="#FFFFFF" strokeWidth={2 * g} />
            {estado === 'no-funciona'
              ? <Path d={`M${medio.x - 4 * g},${medio.y - 4 * g} L${medio.x + 4 * g},${medio.y + 4 * g} M${medio.x + 4 * g},${medio.y - 4 * g} L${medio.x - 4 * g},${medio.y + 4 * g}`}
                stroke="#FFFFFF" strokeWidth={2.2 * g} strokeLinecap="round" />
              : <Path d={`M${medio.x - 5 * g},${medio.y} L${medio.x + 5 * g},${medio.y}`} stroke="#FFFFFF" strokeWidth={2.2 * g} strokeLinecap="round" />}
          </React.Fragment>}
          {polo && <React.Fragment>
            <Circle cx={polo.x} cy={polo.y} r={8 * g} fill="#FFFFFF" stroke={color} strokeWidth={2 * g} />
            <SvgText x={polo.x} y={polo.y + 4.5 * g} fontSize={13 * g} fontWeight="900" textAnchor="middle" fill="#111827">{polo.signo}</SvgText>
          </React.Fragment>}
          </React.Fragment>;
        })}
      </SvgLienzo>

      {highlight && art.some(({ c }) => c.id === highlight) && (
        <PulsePath key={highlightNonce} d={art.find(({ c }) => c.id === highlight)!.d} width={width} height={height} g={g} />
      )}

      {/* capa de tacto: solo reacciona cerca de un trazo (tap → editar) */}
      <View style={StyleSheet.absoluteFill} {...panResponder.panHandlers} />
    </View>
  );
}

/** Puntos decorativos de conexión visibles sobre los cuerpos de los equipos. */
export function ConnectionTerminalsLayer({
  connections, getPortAnchor, getPort, resultados, width, height, selectedConnectionId, pending, zoom = 1,
}: Pick<Props, 'connections' | 'getPortAnchor' | 'getPort' | 'resultados' | 'width' | 'height' | 'zoom'> & {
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
    const base = colorDeCable(c, pA, pB);
    const color = nivel === 'BLOQUEO' ? '#DC2626' : base;
    if (a) puntos.push({ id: `${c.id}:origen`, ...a, color });
    if (b) puntos.push({ id: `${c.id}:destino`, ...b, color });
  }
  // el borne conectado no baja de 3 px de radio en pantalla
  const g = grosorEnPantalla(5, zoom, 3) / 5;
  return <View pointerEvents="none" style={[StyleSheet.absoluteFill, { zIndex: 3, elevation: 3 }]}>
    <SvgLienzo width={width} height={height}>
      {puntos.map(p => <React.Fragment key={p.id}>
        {(selectedConnectionId && p.id.startsWith(`${selectedConnectionId}:`)) && <Circle cx={p.x} cy={p.y} r={11 * g} fill="none" stroke="#2563EB" strokeWidth={3 * g} />}
        <Circle cx={p.x} cy={p.y} r={5 * g} fill="#FFF" />
        <Circle cx={p.x} cy={p.y} r={3 * g} fill={p.color} />
      </React.Fragment>)}
      {pending && (() => {
        const p = getPortAnchor?.(pending.deviceId, pending.portId);
        return p ? <React.Fragment>
          <Circle cx={p.x} cy={p.y} r={12 * g} fill="none" stroke="#2563EB" strokeWidth={3 * g} />
          <Circle cx={p.x} cy={p.y} r={5 * g} fill="#2563EB" />
        </React.Fragment> : null;
      })()}
    </SvgLienzo>
  </View>;
}
