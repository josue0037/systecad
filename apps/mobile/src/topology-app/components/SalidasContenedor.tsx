import React from "react";
import { Text, TouchableOpacity, View } from "react-native";
import Svg, { Circle, Polyline } from "react-native-svg";
import type { Connection, ID } from "../types";

type Punto = { x: number; y: number };

interface Props {
  salidas: Connection[];
  /** true si el equipo está dentro del contenedor que se ve. */
  dentro: (deviceId: ID) => boolean;
  anclaPuerto: (deviceId: ID, puertoId: string) => Punto | null;
  getAnchorPos: (deviceId: ID) => Punto | null;
  /** x del borde derecho de la caja del contenedor, en coordenadas del lienzo. */
  borde: number;
  ancho: number;
  alto: number;
  resaltada?: ID | null;
  color: (c: Connection) => string;
  /** Nombre del equipo de afuera y dónde está. */
  etiqueta: (deviceId: ID) => string;
  onSalida: (connectionId: ID) => void;
  /** Dibuja solo esta salida (encima del velo), en el mismo lugar que tendría entre todas. */
  solo?: ID | null;
}

const RENGLON = 40;
const SEPARACION = 28;

/** Cables que salen del contenedor: van del puerto al borde derecho y terminan en una
 *  etiqueta con el otro extremo. Tocarla lleva a la escala real con el cable resaltado. */
export default function SalidasContenedor({ salidas, dentro, anclaPuerto, getAnchorPos, borde, ancho, alto, resaltada, color, etiqueta, onSalida, solo }: Props) {
  let previo = -Infinity;
  const trazos = salidas.map(c => {
    const adentroEsOrigen = dentro(c.sourceDeviceId);
    const equipo = adentroEsOrigen ? c.sourceDeviceId : c.targetDeviceId;
    const puerto = adentroEsOrigen ? c.sourcePort : c.targetPort;
    const otro = adentroEsOrigen ? c.targetDeviceId : c.sourceDeviceId;
    const a = (puerto ? anclaPuerto(equipo, puerto) : null) ?? (() => { const p = getAnchorPos(equipo); return p ? { x: p.x + 40, y: p.y + 30 } : null; })();
    return a ? { c, a, otro } : null;
  }).filter(t => t !== null).sort((p, q) => p.a.y - q.a.y).map((t, i) => {
    // las etiquetas se apilan sin encimarse; cada cable baja o sube por su propio carril
    const y = Math.max(t.a.y, previo + RENGLON);
    previo = y;
    return { ...t, y, carril: borde + 12 + (i % 6) * 6 };
  }).filter(t => !solo || t.c.id === solo);
  return <>
    <Svg pointerEvents="none" width={ancho} height={alto} style={{ position: "absolute", left: 0, top: 0 }}>
      {trazos.map(t => {
        const activo = t.c.id === resaltada;
        const puntos = `${t.a.x},${t.a.y} ${t.carril},${t.a.y} ${t.carril},${t.y} ${borde + SEPARACION + 40},${t.y}`;
        return <React.Fragment key={t.c.id}>
          {activo ? <Polyline points={puntos} fill="none" stroke="#93C5FD" strokeWidth={10} strokeOpacity={0.7} strokeLinejoin="round" /> : null}
          <Polyline points={puntos} fill="none" stroke={color(t.c)} strokeWidth={activo ? 3.5 : 2.5} strokeLinejoin="round" />
          <Circle cx={t.a.x} cy={t.a.y} r={3.5} fill={color(t.c)} />
        </React.Fragment>;
      })}
    </Svg>
    {trazos.map(t => <TouchableOpacity key={t.c.id} onPress={() => onSalida(t.c.id)} accessibilityRole="button"
      accessibilityLabel={`Cable hacia ${etiqueta(t.otro)}: ver a escala real`} testID={`salida-${t.c.id}`}
      style={{ position: "absolute", left: borde + SEPARACION + 40, top: t.y - 16, height: 32, maxWidth: 280, flexDirection: "row", alignItems: "center",
        paddingHorizontal: 10, borderRadius: 16, borderWidth: t.c.id === resaltada ? 2 : 1, borderColor: t.c.id === resaltada ? "#2563EB" : "#CBD5E1", backgroundColor: "#FFFFFF" }}>
      <Text style={{ fontSize: 12, color: "#1E3A8A", fontWeight: "700" }} numberOfLines={1}>
        {t.c.id === resaltada ? `Ver con ${etiqueta(t.otro)} ›` : `Sale a ${etiqueta(t.otro)} ›`}
      </Text>
    </TouchableOpacity>)}
  </>;
}
