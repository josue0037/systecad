import React, { useCallback, useMemo, useState } from "react";
import { LayoutChangeEvent, ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import Svg, { Circle, G, Line, Polyline, Rect, Text as SvgText } from "react-native-svg";
import { Maximize, Minus, Plus, Trash2 } from "lucide-react-native";
import {
  ANCHO_RIEL_19_MM, ESCENA_IMAGEN_ENCARGADO, ESTRUCTURAS, MEDIDAS_EQUIPO, MM_POR_U,
  cajaMontaje, colorMedio, cuerpoMontaje, describirCable, escalaPantalla, limitesEscena, medioCable, puertosFisicos,
  rutaCable, textoMedida, validarDiagrama, validarMontajes, type ConexionDiagrama, type Montaje, type PuertoFisico, type Resultado,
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
// un RJ45 mide 16 mm: con menos de 6 px en pantalla no se puede atinar al puerto correcto
const PUERTO_MINIMO_PX = 6;

type Extremo = { montaje: string; puerto: string };
interface Cable { id: string; a: Extremo; b: Extremo; carril: number }

const MONTAJES = new Map(ESCENA.montajes.map(m => [m.id, m]));
// puertos de cada equipo en su lugar físico, en mm
const PUERTOS = new Map(ESCENA.montajes.map(m => {
  const ficha = catalogoBeta.fichas[m.modeloId];
  return [m.id, ficha ? puertosFisicos(ficha, cuerpoMontaje(ESCENA, m)) : []];
}));
const FICHAS = ESCENA.montajes.map(m => catalogoBeta.fichas[m.modeloId]).filter(f => f !== undefined);
const DISPOSITIVOS = ESCENA.montajes.map(m => ({ id: m.id, modeloId: m.modeloId }));
const puertoFicha = (e: Extremo) => catalogoBeta.fichas[MONTAJES.get(e.montaje)!.modeloId]?.puertos.find(p => p.id === e.puerto);
const fisico = (e: Extremo) => PUERTOS.get(e.montaje)?.find(p => p.id === e.puerto);
const mismo = (x: Extremo, y: Extremo) => x.montaje === y.montaje && x.puerto === y.puerto;
const comoConexion = (c: Cable): ConexionDiagrama => ({ id: c.id, desde: c.a.montaje, puertoDesde: c.a.puerto, hacia: c.b.montaje, puertoHacia: c.b.puerto });
const validar = (cables: Cable[]) => validarDiagrama(FICHAS, DISPOSITIVOS, cables.map(comoConexion), {});

function ruta(c: Cable) {
  const extremo = (e: Extremo) => ({ estructuraId: MONTAJES.get(e.montaje)!.estructuraId, puerto: fisico(e)! });
  return rutaCable(ESCENA, extremo(c.a), extremo(c.b), c.carril);
}

/** Prueba de vista física: las estructuras y equipos de la imagen del encargado
 *  dibujados a una sola escala con sus medidas del fabricante. Solo para ver. */
export default function EscalaReal() {
  const limites = useMemo(() => limitesEscena(ESCENA), []);
  const hallazgos = useMemo(() => validarMontajes(ESCENA), []);
  const [area, setArea] = useState({ ancho: 0, alto: 0 });
  const [zoom, setZoom] = useState<number | null>(null);
  const [elegido, setElegido] = useState<Montaje | null>(null);
  const [cables, setCables] = useState<Cable[]>([]);
  const [seleccion, setSeleccion] = useState<Extremo | null>(null);
  const [cableElegido, setCableElegido] = useState<string | null>(null);
  const [mensaje, setMensaje] = useState<string | null>(null);
  const resultados = useMemo(() => validar(cables), [cables]);
  const rutas = useMemo(() => new Map(cables.map(c => [c.id, ruta(c)])), [cables]);
  const largoTotal = [...rutas.values()].reduce((s, r) => s + r.largoMm, 0);

  // primer toque elige el puerto; el segundo tiende el cable si las reglas no lo bloquean
  const tocarPuerto = useCallback((e: Extremo) => {
    setElegido(null); setCableElegido(null);
    if (cables.some(c => mismo(c.a, e) || mismo(c.b, e))) { setSeleccion(null); setMensaje("Ese puerto ya tiene un cable: un conector recibe un solo cable."); return; }
    if (!seleccion) { setSeleccion(e); setMensaje(null); return; }
    if (mismo(seleccion, e)) { setSeleccion(null); return; }
    const misma = MONTAJES.get(seleccion.montaje)!.estructuraId === MONTAJES.get(e.montaje)!.estructuraId;
    const carril = cables.filter(c => (MONTAJES.get(c.a.montaje)!.estructuraId === MONTAJES.get(c.b.montaje)!.estructuraId) === misma).length;
    const nuevo: Cable = { id: `cable-${Date.now()}`, a: seleccion, b: e, carril };
    const resultado = validar([...cables, nuevo]).get(nuevo.id);
    setSeleccion(null);
    if (resultado?.nivel === "BLOQUEO") { setMensaje(`Conexión bloqueada: ${resultado.hallazgos[0]?.mensaje ?? ""}`); return; }
    setCables([...cables, nuevo]);
    setMensaje(null);
  }, [cables, seleccion]);
  const angosta = useWindowDimensions().width < 480;

  const ajuste = area.ancho > 0
    ? Math.min((area.ancho - 2 * MARGEN_PX - DERECHA_PX) / limites.ancho, (area.alto - ARRIBA_PX - ABAJO_PX - 2 * MARGEN_PX) / limites.alto)
    : 0.1;
  const k = zoom ?? Math.max(ESCALA_MINIMA, ajuste);
  const escala = escalaPantalla(k);
  const puertosTocables = 15.9 * k >= PUERTO_MINIMO_PX;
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
          {!puertosTocables ? (angosta ? "Acerca (+) para tocar puertos" : "Acerca (+) para poder tocar los puertos y tender cables. Medidas del fabricante.")
            : angosta ? "Toca un puerto y luego otro" : "Toca un puerto RJ45 o SFP y luego otro para tender un cable. Medidas del fabricante."}
        </Text>
        {cables.length > 0 ? <Text style={{ color: "#1E3A8A", fontSize: 12, fontWeight: "700" }} testID="escala-total">
          {`${cables.length} ${cables.length === 1 ? "cable" : "cables"} · ${textoMedida(largoTotal)}`}
        </Text> : null}
        <Boton etiqueta="Alejar" onPress={() => setZoom(Math.max(0.02, k / 1.5))}><Minus size={16} color="#1D4ED8" /></Boton>
        <Boton etiqueta="Acercar" onPress={() => setZoom(Math.min(5, k * 1.5))}><Plus size={16} color="#1D4ED8" /></Boton>
        <Boton etiqueta="Ver todo" onPress={() => setZoom(null)}><Maximize size={16} color="#1D4ED8" /></Boton>
      </View>
      {mensaje ? <TouchableOpacity onPress={() => setMensaje(null)} style={{ padding: 8, backgroundColor: "#FEF3C7" }}>
        <Text style={{ color: "#78350F" }}>{mensaje}  Cerrar</Text>
      </TouchableOpacity> : seleccion ? <Text style={{ padding: 8, backgroundColor: "#EFF6FF", color: "#1E3A8A" }}>
        {`${seleccion.montaje} · ${puertoFicha(seleccion)?.nombre ?? seleccion.puerto}: ahora toca el otro extremo.`}
      </Text> : null}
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
              {cables.map(c => {
                const r = rutas.get(c.id)!;
                const pa = puertoFicha(c.a), pb = puertoFicha(c.b);
                const color = pa && pb ? colorMedio(medioCable(pa, pb), pa.polaridad ?? pb.polaridad) : "#374151";
                const puntos = r.puntos.map(([x, y]) => `${X(x)},${Y(y)}`).join(" ");
                const aviso = resultados.get(c.id)?.nivel === "AVISO";
                const activo = cableElegido === c.id;
                return <G key={c.id} onPress={() => { setCableElegido(c.id); setElegido(null); }}>
                  <Polyline points={puntos} fill="none" stroke="transparent" strokeWidth={14} />
                  {activo ? <Polyline points={puntos} fill="none" stroke="#93C5FD" strokeWidth={9} strokeOpacity={0.6} /> : null}
                  <Polyline points={puntos} fill="none" stroke={color} strokeWidth={2.5} strokeLinejoin="round" />
                  {aviso ? <Polyline points={puntos} fill="none" stroke="#D97706" strokeWidth={1.2} strokeDasharray="7 5" /> : null}
                </G>;
              })}
              {ESCENA.montajes.map(m => (PUERTOS.get(m.id) ?? []).map(p => {
                const e = { montaje: m.id, puerto: p.id };
                const ocupado = cables.some(c => mismo(c.a, e) || mismo(c.b, e));
                const elegidoAhora = seleccion !== null && mismo(seleccion, e);
                return <PuertoDibujo key={`${m.id}:${p.id}`} p={p} X={X} Y={Y} k={k} ocupado={ocupado} elegido={elegidoAhora}
                  onPress={p.conectable && puertosTocables ? () => tocarPuerto(e) : undefined} etiqueta={`${m.id}, puerto ${p.nombre}`} />;
              }))}
              <BarraEscala x={MARGEN_PX} y={ARRIBA_PX - 10} px={escala.barraPx} mm={escala.barraMm} razon={escala.razon} />
            </Svg>
          </ScrollView>
        </ScrollView>
      </View>
      {elegido ? <Detalle montaje={elegido} onCerrar={() => setElegido(null)} /> : null}
      {cableElegido && cables.some(c => c.id === cableElegido) ? <DetalleCable cable={cables.find(c => c.id === cableElegido)!}
        largoMm={rutas.get(cableElegido)!.largoMm} resultado={resultados.get(cableElegido)}
        onQuitar={() => { setCables(cables.filter(c => c.id !== cableElegido)); setCableElegido(null); }}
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
      <Rotulo x={x + w + 8} y={y + h / 2 + 4} texto={montaje.id} />
    </G>;
  }
  if (med.unidadesRack) {
    // caja de 1U con orejas a lo ancho del riel; el cuerpo mide lo que dice el fabricante
    const cw = med.anchoMm * k, ch = med.altoMm * k, cx = x + (w - cw) / 2, cy = y + (h - ch) / 2;
    return <G>
      <Rect x={x} y={cy} width={w} height={ch} fill="#9CA3AF" />
      <Rect x={cx} y={cy} width={cw} height={ch} fill={carcasa} />
      <Rotulo x={x + w + 8} y={cy + ch / 2 + 4} texto={montaje.id} />
    </G>;
  }
  return <G>
    <Rect x={x} y={y} width={w} height={h} fill={carcasa} stroke="#374151" strokeWidth={1} rx={2} />
    {med.cara === "frente" ? null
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

/** Conector en su lugar y tamaño real; los que admiten cable se pueden tocar. */
function PuertoDibujo({ p, X, Y, k, ocupado, elegido, onPress, etiqueta }: {
  p: PuertoFisico; X: (mm: number) => number; Y: (mm: number) => number; k: number;
  ocupado: boolean; elegido: boolean; onPress?: () => void; etiqueta: string;
}) {
  const x = X(p.x), y = Y(p.y + p.alto), w = Math.max(2, p.ancho * k), h = Math.max(2, p.alto * k);
  // área de toque mínima de ~12 px aunque el conector se vea diminuto
  const toque = Math.max(0, 12 - Math.min(w, h)) / 2;
  return <G onPress={onPress} accessibilityLabel={etiqueta}>
    {onPress ? <Rect x={x - toque} y={y - toque} width={w + 2 * toque} height={h + 2 * toque} fill="transparent" /> : null}
    <Rect x={x} y={y} width={w} height={h} fill={p.familia === "DC-JACK" || p.familia === "TERMINAL" ? "#111827" : "#1F2937"}
      stroke={elegido ? "#2563EB" : ocupado ? "#16A34A" : onPress ? "#CBD5E1" : "#6B7280"} strokeWidth={elegido ? 2.5 : ocupado ? 1.5 : 0.75} />
  </G>;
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

function DetalleCable({ cable, largoMm, resultado, onQuitar, onCerrar }: {
  cable: Cable; largoMm: number; resultado?: Resultado; onQuitar: () => void; onCerrar: () => void;
}) {
  const pa = puertoFicha(cable.a), pb = puertoFicha(cable.b);
  return <View style={{ position: "absolute", left: 12, right: 12, bottom: 12, padding: 12, gap: 4, borderRadius: 8, backgroundColor: "#FFFFFF", borderWidth: 1, borderColor: "#CBD5E1" }}
    testID="escala-detalle-cable">
    <Text style={{ fontWeight: "800", color: "#111827" }}>{pa && pb ? describirCable(pa, pb) : "Cable"}</Text>
    <Text style={{ color: "#334155", fontSize: 12, fontFamily: "monospace" }}>
      {`${cable.a.montaje} ${pa?.nombre ?? cable.a.puerto} → ${cable.b.montaje} ${pb?.nombre ?? cable.b.puerto}`}
    </Text>
    <Text style={{ color: "#334155", fontSize: 12 }}>{`Largo aproximado: ${textoMedida(largoMm)} (recorrido + 10 % de holgura)`}</Text>
    {resultado?.hallazgos.map(h => <Text key={h.codigo} style={{ color: "#92400E", fontSize: 11 }}>{h.mensaje}</Text>)}
    <View style={{ flexDirection: "row", gap: 8, marginTop: 4 }}>
      <TouchableOpacity onPress={onQuitar} accessibilityRole="button" style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 36, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "#FCA5A5" }}>
        <Trash2 size={13} color="#B91C1C" /><Text style={{ color: "#B91C1C", fontWeight: "700", fontSize: 12 }}>Quitar cable</Text>
      </TouchableOpacity>
      <TouchableOpacity onPress={onCerrar} accessibilityRole="button" style={{ minHeight: 36, paddingHorizontal: 10, justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
        <Text style={{ color: "#1E3A5F", fontWeight: "700", fontSize: 12 }}>Cerrar</Text>
      </TouchableOpacity>
    </View>
  </View>;
}
