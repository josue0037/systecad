import React, { useMemo, useState } from "react";
import { LayoutChangeEvent, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { Maximize, Minus, Plus } from "lucide-react-native";
import {
  ANCHO_RIEL_19_MM, ESCENA_IMAGEN_ENCARGADO, ESTRUCTURAS, MEDIDAS_EQUIPO, MM_POR_U,
  cajaMontaje, escalaPantalla, limitesEscena, textoMedida, validarMontajes, type Montaje,
} from "@compuzells/core";
import { catalogoBeta } from "./catalogo";

const ESCENA = ESCENA_IMAGEN_ENCARGADO;
const MARGEN_PX = 40;
// espacio para rótulos: arriba (título de torre) y abajo (nombre de cada estructura)
const ARRIBA_PX = 30, ABAJO_PX = 70, DERECHA_PX = 140;
const TORRE = "#1F5E7A";
const LETRA = "Inter, system-ui, sans-serif";
// por debajo de esta escala los rótulos se enciman: mejor desplazarse a los lados
const ESCALA_MINIMA = 0.11;

/** Prueba de vista física: las estructuras y equipos de la imagen del encargado
 *  dibujados a una sola escala con sus medidas del fabricante. Solo para ver. */
export default function EscalaReal() {
  const limites = useMemo(() => limitesEscena(ESCENA), []);
  const hallazgos = useMemo(() => validarMontajes(ESCENA), []);
  const [area, setArea] = useState({ ancho: 0, alto: 0 });
  const [zoom, setZoom] = useState<number | null>(null);
  const [elegido, setElegido] = useState<Montaje | null>(null);
  const angosta = useWindowDimensions().width < 480;

  const ajuste = area.ancho > 0
    ? Math.min((area.ancho - 2 * MARGEN_PX - DERECHA_PX) / limites.ancho, (area.alto - ARRIBA_PX - ABAJO_PX - 2 * MARGEN_PX) / limites.alto)
    : 0.1;
  const k = zoom ?? Math.max(ESCALA_MINIMA, ajuste);
  const escala = escalaPantalla(k);
  const ancho = limites.ancho * k + 2 * MARGEN_PX + DERECHA_PX;
  const alto = limites.alto * k + ARRIBA_PX + ABAJO_PX + 2 * MARGEN_PX;
  const suelo = alto - ABAJO_PX - MARGEN_PX;
  const X = (mm: number) => MARGEN_PX + mm * k;
  const Y = (mm: number) => suelo - mm * k; // y en mm crece hacia arriba desde el suelo

  const medir = (e: LayoutChangeEvent) => setArea({ ancho: e.nativeEvent.layout.width, alto: e.nativeEvent.layout.height });

  return (
    <View style={{ flex: 1, backgroundColor: "#FFFFFF" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6, borderBottomWidth: 1, borderBottomColor: "#E5E7EB", flexWrap: "wrap" }}>
        <Text style={{ fontWeight: "800", color: "#111827" }}>Escala real</Text>
        <Text style={{ color: "#6B7280", fontSize: 12, flex: 1 }} numberOfLines={angosta ? 1 : 2}>
          {angosta ? "Prueba: sitio de la imagen" : "Prueba con el sitio de la imagen de ejemplo. Medidas del fabricante; solo para ver."}
        </Text>
        <Boton etiqueta="Alejar" onPress={() => setZoom(Math.max(0.02, k / 1.5))}><Minus size={16} color="#1D4ED8" /></Boton>
        <Boton etiqueta="Acercar" onPress={() => setZoom(Math.min(5, k * 1.5))}><Plus size={16} color="#1D4ED8" /></Boton>
        <Boton etiqueta="Ver todo" onPress={() => setZoom(null)}><Maximize size={16} color="#1D4ED8" /></Boton>
      </View>
      {hallazgos.length > 0 ? <Text style={{ padding: 8, backgroundColor: "#FEE2E2", color: "#7F1D1D" }}>{hallazgos.map(h => h.mensaje).join(" · ")}</Text> : null}
      <View style={{ flex: 1 }} onLayout={medir} testID="escala-real">
        <ScrollView style={{ flex: 1 }} contentContainerStyle={{ minHeight: "100%" }}>
          <ScrollView horizontal contentContainerStyle={{ minWidth: "100%" }}>
            <Svg width={ancho} height={alto}>
              <Line x1={0} y1={suelo} x2={ancho} y2={suelo} stroke="#CBD5E1" strokeWidth={1} />
              {ESCENA.estructuras.map(lugar => {
                const est = ESTRUCTURAS[lugar.estructura];
                const x = X(lugar.xMm), w = est.anchoMm * k, h = est.altoMm * k, y = Y(est.altoMm);
                return <G key={lugar.id}>
                  {est.tipo === "torre" ? <Torre x={x} y={y} w={w} h={h} paso={500 * k} />
                    : est.tipo === "rack" ? <Rack x={x} y={y} w={w} h={h} k={k} unidades={est.unidades ?? 0} altoMm={est.altoMm} />
                    : <Gabinete x={x} y={y} w={w} h={h} m={(est.margenMm ?? 0) * k} />}
                  <SvgText x={x + w / 2} y={suelo + 20} textAnchor="middle" fontSize={12} fontWeight="700" fill="#111827" fontFamily={LETRA}>{est.rotulo}</SvgText>
                  <SvgText x={x + w / 2} y={suelo + 36} textAnchor="middle" fontSize={11} fill="#6B7280" fontFamily={LETRA}>
                    {`${textoMedida(est.anchoMm)} × ${textoMedida(est.altoMm)}`}
                  </SvgText>
                </G>;
              })}
              {ESCENA.montajes.map(m => {
                const c = cajaMontaje(ESCENA, m);
                // dentro del gabinete no caben los rótulos: van a su derecha con una guía
                const lugar = ESCENA.estructuras.find(e => e.id === m.estructuraId)!;
                const est = ESTRUCTURAS[lugar.estructura];
                const derecha = est.tipo === "gabinete" ? X(lugar.xMm + est.anchoMm) : undefined;
                return <G key={m.id} onPress={() => setElegido(m)}>
                  <Equipo montaje={m} x={X(c.x)} y={Y(c.y + c.alto)} w={c.ancho * k} h={c.alto * k} k={k} derecha={derecha} />
                </G>;
              })}
              <BarraEscala x={MARGEN_PX} y={ARRIBA_PX - 10} px={escala.barraPx} mm={escala.barraMm} razon={escala.razon} />
            </Svg>
          </ScrollView>
        </ScrollView>
      </View>
      {elegido ? <Detalle montaje={elegido} onCerrar={() => setElegido(null)} /> : null}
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

function Gabinete({ x, y, w, h, m }: { x: number; y: number; w: number; h: number; m: number }) {
  return <G>
    <Rect x={x} y={y} width={w} height={h} fill="#6B7280" rx={2} />
    <Rect x={x + m} y={y + m} width={w - 2 * m} height={h - 2 * m} fill="#D1D5DB" />
  </G>;
}

/** Equipo dibujado con su medida real; los puertos RJ45/SFP con su tamaño físico aproximado. */
function Equipo({ montaje, x, y, w, h, k, derecha }: { montaje: Montaje; x: number; y: number; w: number; h: number; k: number; derecha?: number }) {
  const ficha = catalogoBeta.fichas[montaje.modeloId];
  const med = MEDIDAS_EQUIPO[montaje.modeloId];
  const carcasa = ficha?.frente.disposicion?.colorCarcasa ?? "#9CA3AF";
  if (med.cara === "plato") {
    const redondo = montaje.modeloId.includes("powerbeam");
    return <G>
      {redondo ? <Circle cx={x + w / 2} cy={y + h / 2} r={w / 2} fill={carcasa} stroke="#CBD5E1" strokeWidth={1.5} />
        : <Rect x={x} y={y} width={w} height={h} rx={w * 0.12} fill={carcasa} stroke="#CBD5E1" strokeWidth={1.5} />}
      <Rect x={x + w / 2 - 25 * k} y={y + h * 0.35} width={50 * k} height={h * 0.45} rx={10 * k} fill="#FFFFFF" stroke="#E5E7EB" />
      {[0, 1, 2, 3].map(i => <Circle key={i} cx={x + w / 2 + (i - 1.5) * 22 * k} cy={y + h * 0.18} r={Math.max(1, 5 * k)} fill="#6B7280" />)}
      <Rect x={x + w / 2 - 9 * k} y={y + h * 0.82} width={18 * k} height={14 * k} fill="#111827" />
      <Rotulo x={x + w + 8} y={y + h / 2 + 4} texto={montaje.id} />
    </G>;
  }
  if (med.unidadesRack) {
    // caja de 1U con orejas a lo ancho del riel; el cuerpo mide lo que dice el fabricante
    const cw = med.anchoMm * k, ch = med.altoMm * k, cx = x + (w - cw) / 2, cy = y + (h - ch) / 2;
    return <G>
      <Rect x={x} y={cy} width={w} height={ch} fill="#9CA3AF" />
      <Rect x={cx} y={cy} width={cw} height={ch} fill={carcasa} />
      <Puertos ficha={ficha} x={cx} y={cy} w={cw} h={ch} k={k} />
      <Rotulo x={x + w + 8} y={cy + ch / 2 + 4} texto={montaje.id} />
    </G>;
  }
  return <G>
    <Rect x={x} y={y} width={w} height={h} fill={carcasa} stroke="#374151" strokeWidth={1} rx={2} />
    {med.cara === "frente" ? <Puertos ficha={ficha} x={x} y={y} w={w} h={h} k={k} />
      : <Rect x={x + w * 0.35} y={y + h * 0.3} width={w * 0.3} height={h * 0.25} fill="#2563EB" />}
    {derecha !== undefined ? <G>
      <Line x1={x + w} y1={y + h / 2} x2={derecha + 4} y2={y + h / 2} stroke="#6B7280" strokeWidth={0.75} strokeDasharray="3 2" />
      <Rotulo x={derecha + 8} y={y + h / 2 + 4} texto={montaje.id} />
    </G> : <Rotulo x={x + w + 8} y={y + h / 2 + 4} texto={montaje.id} />}
  </G>;
}

function Rotulo({ x, y, texto }: { x: number; y: number; texto: string }) {
  return <SvgText x={x} y={y} fontSize={12} fill="#111827" fontFamily={LETRA}>{texto}</SvgText>;
}

const ANCHO_PUERTO_MM: Record<string, number> = { RJ45: 15.9, SFP: 14, "DC-JACK": 9, USB: 13 };

function Puertos({ ficha, x, y, w, h, k }: { ficha: (typeof catalogoBeta.fichas)[string] | undefined; x: number; y: number; w: number; h: number; k: number }) {
  if (!ficha || k * 15 < 3) return null;
  const frente = ficha.frente.disposicion?.caras.find(c => c.id === "frente")?.puertos ?? [];
  const puertos = frente.map(id => ficha.puertos.find(p => p.id === id.split("|")[0])).filter(p => p !== undefined);
  const anchos = puertos.map(p => (ANCHO_PUERTO_MM[p.conector.familia] ?? 10) * k);
  const total = anchos.reduce((a, b) => a + b, 0) + Math.max(0, puertos.length - 1) * 1.5 * k;
  let px = x + w - total - 4 * k;
  const alto = Math.min(h * 0.6, 13.5 * k);
  return <G>{puertos.map((p, i) => {
    const r = <Rect key={p.id} x={px} y={y + (h - alto) / 2} width={anchos[i]} height={alto}
      fill={p.conector.familia === "DC-JACK" ? "#111827" : "#1F2937"} stroke="#9CA3AF" strokeWidth={0.5} />;
    px += anchos[i] + 1.5 * k;
    return r;
  })}</G>;
}

function Detalle({ montaje, onCerrar }: { montaje: Montaje; onCerrar: () => void }) {
  const med = MEDIDAS_EQUIPO[montaje.modeloId];
  const ficha = catalogoBeta.fichas[montaje.modeloId];
  return <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar detalle"
    style={{ position: "absolute", left: 12, right: 12, bottom: 12, padding: 12, borderRadius: 8, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1" }}>
    <Text style={{ fontWeight: "800", color: "#111827" }}>{`${ficha?.marca ?? ""} ${ficha?.modelo ?? montaje.modeloId}`.trim()}</Text>
    <Text style={{ color: "#334155", fontSize: 12 }}>{`${textoMedida(med.anchoMm)} × ${textoMedida(med.altoMm)} × ${textoMedida(med.fondoMm)}${med.unidadesRack ? ` · ${med.unidadesRack}U` : ""}`}</Text>
    <Text style={{ color: "#6B7280", fontSize: 11 }}>{`Fuente: ${med.fuente}`}</Text>
  </TouchableOpacity>;
}
