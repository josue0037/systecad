import React, { useEffect, useMemo, useRef, useState } from "react";
import { Platform, Pressable, ScrollView, StyleSheet, Text, View } from "react-native";
import { BatteryWarning, ChevronDown, ChevronUp, Diff, Eye, Flame, Sun, X, Zap } from "lucide-react-native";
import type { LucideIcon } from "lucide-react-native";
import type { FaseRecomendacion, PasoRecomendado, Peligro, Recomendaciones as Datos } from "@compuzells/core";
import { ESTADOS, numerar, SECCIONES } from "./Recomendaciones";
import { HOJA } from "./estilosHoja";

interface Props {
  datos: Datos;
  /** Encima del lienzo (pantallas medianas) en lugar de a su lado. */
  flotante?: boolean;
  onClose: () => void;
  onVerEjemplo?: () => void;
  onGuia?: () => void;
  /** Guía activa: el botón cambia a "Guiando…". */
  guiando?: boolean;
  onSimular?: (paso: PasoRecomendado) => void;
}

const PESTANAS: Record<FaseRecomendacion, string> = { preparar: "Antes", conectar: "Conectar", energizar: "Energizar", desconectar: "Desconectar" };
const CHIPS: Record<Peligro, { Icono: LucideIcon; texto: string; color: string; fondo: string }> = {
  corto: { Icono: Zap, texto: "Corto", color: "#B91C1C", fondo: "#FEE2E2" },
  sobrecarga: { Icono: Flame, texto: "Sobrecarga", color: "#C2410C", fondo: "#FFEDD5" },
  polaridad: { Icono: Diff, texto: "Polaridad", color: "#7C3AED", fondo: "#EDE9FE" },
  "voltaje-fv": { Icono: Sun, texto: "Voltaje FV", color: "#A16207", fondo: "#FEF9C3" },
  laser: { Icono: Eye, texto: "Láser", color: "#BE185D", fondo: "#FCE7F3" },
  descarga: { Icono: BatteryWarning, texto: "Descarga", color: "#0E7490", fondo: "#CFFAFE" },
};
const web = Platform.OS === "web";

/** Peligro de un paso con ícono y color fijos, en lugar del emoji de la hoja del teléfono. */
export function ChipPeligro({ peligro }: { peligro: Peligro }) {
  const { Icono, texto, color, fondo } = CHIPS[peligro];
  return <View style={[styles.chip, { backgroundColor: fondo }]} testID={`peligro-${peligro}`}>
    <Icono size={12} color={color} strokeWidth={2.5} />
    <Text style={[styles.chipTexto, { color }]}>{texto}</Text>
  </View>;
}

/** El "!" en escritorio: panel a la derecha del lienzo, sin velo, para seguir conectando con los pasos a la vista. */
export default function PanelRecomendaciones({ datos, flotante, onClose, onVerEjemplo, onGuia, guiando, onSimular }: Props) {
  const conexiones = datos.pasos.filter(p => p.fase === "conectar" && p.estado !== "info");
  const hechas = conexiones.filter(p => p.estado === "hecho").length;
  const actual = conexiones.find(p => p.estado !== "hecho")?.id;
  const secciones = useMemo(() => SECCIONES.map(s => ({ ...s, pasos: datos.pasos.filter(p => p.fase === s.fase) })).filter(s => s.pasos.length), [datos.pasos]);

  const scroll = useRef<ScrollView>(null);
  const raiz = useRef<View>(null);
  const posiciones = useRef<Partial<Record<FaseRecomendacion | "actual", number>>>({});
  const [fase, setFase] = useState<FaseRecomendacion | null>(secciones[0]?.fase ?? null);
  const llegoAlActual = useRef(false);
  const irA = (y: number | undefined) => { if (y !== undefined) scroll.current?.scrollTo({ y: Math.max(0, y - 8), animated: true }); };

  // Esc cierra y el foco vuelve al "!"; ↑ ↓ pasan de paso en paso
  useEffect(() => {
    if (!web || typeof document === "undefined") return;
    const tecla = (e: KeyboardEvent) => {
      if (e.key === "Escape") { e.preventDefault(); onClose(); return; }
      if (e.key !== "ArrowDown" && e.key !== "ArrowUp") return;
      const nodo = raiz.current as unknown as HTMLElement | null;
      if (!nodo || !nodo.contains(document.activeElement)) return;
      const pasos = Array.from(nodo.querySelectorAll<HTMLElement>('[data-testid^="paso-"]'));
      const i = pasos.findIndex(p => p.contains(document.activeElement));
      const siguiente = pasos[e.key === "ArrowDown" ? i + 1 : Math.max(0, i - 1)];
      if (siguiente) { e.preventDefault(); siguiente.focus(); }
    };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onClose]);

  const alDesplazar = (y: number) => {
    let visible = secciones[0]?.fase ?? null;
    for (const s of secciones) if ((posiciones.current[s.fase] ?? Infinity) <= y + 24) visible = s.fase;
    setFase(f => f === visible ? f : visible);
  };

  return <View ref={raiz} style={[styles.panel, flotante && styles.flotante]} testID="recomendaciones" accessibilityRole={"complementary" as any} accessibilityLabel="Cómo conectar">
    <View style={styles.encabezado}>
      <View style={styles.filaTitulo}>
        <View style={styles.signo}><Text style={styles.signoTexto}>!</Text></View>
        <Text style={styles.titulo}>Cómo conectar</Text>
        <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar recomendaciones (Esc)" testID="recomendaciones-cerrar"
          style={({ hovered, focused }: any) => [styles.cerrar, (hovered || focused) && styles.cerrarActivo]}>
          <X size={18} color={HOJA.tinta2} />
        </Pressable>
      </View>
      {conexiones.length ? <View style={{ gap: 6 }}>
        <Text style={styles.progreso} testID="recomendaciones-progreso">{hechas} de {conexiones.length} pasos de conexión listos</Text>
        <View style={styles.barra} accessibilityRole="progressbar" accessibilityValue={{ min: 0, max: conexiones.length, now: hechas }}>
          <View style={[styles.barraLlena, { width: `${(hechas / conexiones.length) * 100}%` }]} />
        </View>
        {onGuia && datos.pendientes ? <Pressable onPress={onGuia} accessibilityRole="button" accessibilityState={{ selected: !!guiando }} testID="recomendaciones-guia"
          style={({ hovered, focused }: any) => [styles.guia, guiando && styles.guiaActiva, (hovered || focused) && !guiando && styles.guiaHover]}>
          <Text style={[styles.guiaTexto, guiando && styles.guiaTextoActiva]}>{guiando ? "Guiando en el lienzo…" : "Guíame en el lienzo"}</Text>
        </Pressable> : null}
      </View> : null}
      {secciones.length > 1 ? <View style={styles.pestanas} accessibilityRole="tablist">
        {secciones.map(s => {
          const activa = fase === s.fase;
          const n = s.fase === "conectar" ? conexiones.length : s.pasos.length;
          return <Pressable key={s.fase} accessibilityRole="tab" accessibilityState={{ selected: activa }} testID={`pestana-${s.fase}`}
            onPress={() => { setFase(s.fase); irA(posiciones.current[s.fase]); }}
            style={({ hovered, focused }: any) => [styles.pestana, activa && styles.pestanaActiva, !activa && (hovered || focused) && styles.pestanaHover]}>
            <Text style={[styles.pestanaTexto, activa && styles.pestanaTextoActiva]}>{PESTANAS[s.fase]}</Text>
            <Text style={[styles.pestanaConteo, activa && styles.pestanaTextoActiva]}>{n}</Text>
          </Pressable>;
        })}
      </View> : null}
    </View>

    <ScrollView ref={scroll} contentContainerStyle={styles.contenido} scrollEventThrottle={32}
      onScroll={e => alDesplazar(e.nativeEvent.contentOffset.y)}>
      {datos.vacio ? <View style={styles.caja} testID="recomendaciones-vacio">
        <Text style={styles.texto}>Agrega al lienzo los equipos que vas a instalar, por ejemplo un panel, un controlador y una batería, y aquí verás en qué orden se conectan.</Text>
        {onVerEjemplo ? <Pressable onPress={onVerEjemplo} accessibilityRole="button" style={({ hovered }: any) => [styles.boton, hovered && { backgroundColor: "#FDE68A" }]} testID="recomendaciones-ejemplo">
          <Text style={styles.botonTexto}>Ver ejemplo</Text>
        </Pressable> : null}
      </View> : !datos.pasos.length ? <View style={styles.caja}>
        <Text style={styles.texto}>Por ahora las recomendaciones cubren el sistema solar, los inversores, los cargadores y los adaptadores PoE, más las notas de los radios y routers que tienen manual en la app. Agrega alguno de esos equipos para ver sus pasos.</Text>
      </View> : secciones.map(s => <Seccion key={s.fase} fase={s.fase} titulo={s.titulo} pasos={s.pasos} actual={actual}
        onSimular={onSimular && s.fase === "desconectar" ? onSimular : undefined}
        onLayout={y => { posiciones.current[s.fase] = y; }}
        onLayoutActual={y => {
          // al abrir, el scroll llega al primer paso pendiente
          if (llegoAlActual.current) return;
          llegoAlActual.current = true;
          setTimeout(() => irA(y), 0);
        }} />)}
      <Text style={styles.aviso}>Estas recomendaciones salen de los manuales del proveedor. No sustituyen al manual ni a la supervisión del encargado.</Text>
    </ScrollView>
  </View>;
}

function Seccion({ fase, titulo, pasos, actual, onLayout, onLayoutActual, onSimular }: {
  fase: FaseRecomendacion; titulo: string; pasos: PasoRecomendado[]; actual?: string; onSimular?: (paso: PasoRecomendado) => void;
  onLayout: (y: number) => void; onLayoutActual: (y: number) => void;
}) {
  // solo se pliegan los hechos: lo pendiente y lo que hay que revisar siempre queda a la vista
  const [verHechos, setVerHechos] = useState(false);
  const filas = numerar(pasos, fase);
  // un paso hecho fuera de orden no se pliega: es justo lo que hay que ver
  const plegable = (p: PasoRecomendado) => p.estado === "hecho" && !p.fueraDeOrden;
  const hechos = filas.filter(([p]) => plegable(p)).length;
  const yRef = useRef(0);
  return <View style={{ gap: 6 }} testID={`recomendaciones-${fase}`} onLayout={e => { yRef.current = e.nativeEvent.layout.y; onLayout(yRef.current); }}>
    <Text style={styles.seccion} accessibilityRole="header">{titulo}</Text>
    {hechos > 1 ? <Pressable onPress={() => setVerHechos(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: verHechos }} testID={`hechos-${fase}`}
      style={({ hovered, focused }: any) => [styles.hechos, (hovered || focused) && styles.hechosHover]}>
      <Text style={styles.hechosTexto}>✓ {hechos} pasos hechos</Text>
      <Text style={styles.hechosAccion}>{verHechos ? "Ocultar" : "Ver"}</Text>
    </Pressable> : null}
    {filas.map(([p, numero]) => hechos > 1 && !verHechos && plegable(p) ? null
      : p.estado === "info" && !numero ? <Nota key={p.id} paso={p} colgada={fase === "conectar"} />
      : <Paso key={p.id} paso={p} numero={numero} actual={p.id === actual} onSimular={onSimular ? () => onSimular(p) : undefined}
        onLayout={p.id === actual ? y => onLayoutActual(yRef.current + y) : undefined} />)}
  </View>;
}

function PorQue({ paso }: { paso: PasoRecomendado }) {
  const [abierto, setAbierto] = useState(false);
  if (!paso.porQue) return null;
  const Flecha = abierto ? ChevronUp : ChevronDown;
  return <>
    <Pressable onPress={() => setAbierto(v => !v)} accessibilityRole="button" accessibilityState={{ expanded: abierto }} testID={`porque-${paso.id}`}
      style={({ hovered, focused }: any) => [styles.porQue, (hovered || focused) && styles.porQueHover]}>
      <Text style={styles.porQueTexto}>¿Por qué?</Text><Flecha size={14} color={HOJA.azul} />
    </Pressable>
    {abierto ? <Text style={styles.explicacion}>{paso.porQue}</Text> : null}
  </>;
}

function Paso({ paso, numero, actual, onLayout, onSimular }: { paso: PasoRecomendado; numero?: number; actual: boolean; onLayout?: (y: number) => void; onSimular?: () => void }) {
  const estado = ESTADOS[paso.estado];
  const hecho = paso.estado === "hecho", revisar = paso.estado === "revisar";
  return <View focusable={web} testID={`paso-${paso.id}`} onLayout={onLayout ? e => onLayout(e.nativeEvent.layout.y) : undefined}
    accessibilityLabel={`${numero ? `Paso ${numero}. ` : ""}${paso.texto}${estado.texto ? `. ${estado.texto}` : ""}`}
    style={[styles.paso, revisar && styles.pasoRevisar, actual && styles.pasoActual, web && styles.enfocable]}>
    <View style={[styles.numero, { backgroundColor: hecho ? estado.fondo : actual ? HOJA.azul : revisar ? estado.fondo : HOJA.gris }]}>
      <Text style={[styles.numeroTexto, { color: hecho || revisar ? estado.color : actual ? "#fff" : HOJA.tinta2 }]}>{hecho ? "✓" : numero ?? estado.marca}</Text>
    </View>
    <View style={{ flex: 1, gap: 6 }}>
      {paso.peligro ? <ChipPeligro peligro={paso.peligro} /> : null}
      <Text style={[styles.texto, hecho && { color: HOJA.tinta3 }]}>{paso.texto}</Text>
      {paso.sinEnergia?.length ? <Text style={styles.sinEnergia}>Se quedan sin energía: {paso.sinEnergia.join(", ")}.</Text> : null}
      {paso.fueraDeOrden ? <Text style={styles.fueraDeOrden} testID={`fuera-de-orden-${paso.id}`}>Fuera de orden</Text> : null}
      <PorQue paso={paso} />
      {onSimular ? <Pressable onPress={onSimular} accessibilityRole="button" testID={`simular-${paso.id}`}
        style={({ hovered, focused }: any) => [styles.simular, (hovered || focused) && styles.simularHover]}>
        <Text style={styles.simularTexto}>¿Qué pasa si lo quito?</Text>
      </Pressable> : null}
      {paso.fuente ? <Text style={styles.fuente}>{paso.fuente}</Text> : null}
    </View>
    {revisar ? <Text style={styles.etiquetaRevisar}>Revisar</Text> : actual ? <Text style={styles.etiquetaActual}>Sigue</Text> : null}
  </View>;
}

/** Nota del manual: va colgada entre los pasos, sin tarjeta ni número. */
function Nota({ paso, colgada }: { paso: PasoRecomendado; colgada: boolean }) {
  return <View focusable={web} testID={`paso-${paso.id}`} accessibilityLabel={paso.texto} style={[styles.nota, colgada && styles.notaColgada, web && styles.enfocable]}>
    {paso.peligro ? <ChipPeligro peligro={paso.peligro} /> : null}
    <Text style={styles.notaTexto}>{paso.texto}</Text>
    {paso.sinEnergia?.length ? <Text style={styles.sinEnergia}>Se quedan sin energía: {paso.sinEnergia.join(", ")}.</Text> : null}
    <PorQue paso={paso} />
    {paso.fuente ? <Text style={styles.fuente}>{paso.fuente}</Text> : null}
  </View>;
}

const styles = StyleSheet.create({
  panel: { width: 400, maxWidth: "42%", backgroundColor: HOJA.fondo, borderLeftWidth: 1, borderLeftColor: HOJA.borde, minHeight: 0 },
  flotante: { position: "absolute", top: 8, right: 8, bottom: 8, maxWidth: "70%", borderWidth: 1, borderColor: HOJA.borde, borderRadius: HOJA.radio, overflow: "hidden", zIndex: 30,
    shadowColor: "#0F172A", shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  encabezado: { backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: HOJA.borde, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, gap: 10 },
  filaTitulo: { flexDirection: "row", alignItems: "center", gap: 8 },
  signo: { width: 26, height: 26, borderRadius: 13, backgroundColor: "#F59E0B", alignItems: "center", justifyContent: "center" },
  signoTexto: { color: "#fff", fontWeight: "900", fontSize: 15 },
  titulo: { flex: 1, fontSize: 16, fontWeight: "800", color: HOJA.tinta },
  cerrar: { width: 34, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center", cursor: "pointer" } as any,
  cerrarActivo: { backgroundColor: HOJA.gris },
  progreso: { color: HOJA.tinta2, fontWeight: "700", fontSize: 13 },
  barra: { height: 6, borderRadius: 3, backgroundColor: HOJA.gris, overflow: "hidden" },
  barraLlena: { height: 6, borderRadius: 3, backgroundColor: "#10B981" },
  pestanas: { flexDirection: "row", gap: 4, backgroundColor: HOJA.gris, borderRadius: 8, padding: 3 },
  pestana: { flex: 1, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 5, paddingVertical: 6, borderRadius: 6, cursor: "pointer" } as any,
  pestanaActiva: { backgroundColor: "#fff", shadowColor: "#0F172A", shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 } },
  pestanaHover: { backgroundColor: "#E2E8F0" },
  pestanaTexto: { fontSize: 12, fontWeight: "700", color: HOJA.tinta3 },
  pestanaTextoActiva: { color: HOJA.tinta },
  pestanaConteo: { fontSize: 11, fontWeight: "700", color: HOJA.tinta3 },
  contenido: { padding: 16, gap: 18 },
  seccion: { fontWeight: "800", color: HOJA.tinta3, fontSize: 12, letterSpacing: 0.6, textTransform: "uppercase" },
  caja: { backgroundColor: "#fff", borderRadius: HOJA.radio, borderWidth: 1, borderColor: HOJA.borde, padding: 14, gap: 10 },
  paso: { flexDirection: "row", gap: 10, backgroundColor: "#fff", borderRadius: HOJA.radio, borderWidth: 1, borderColor: HOJA.borde, padding: 12 },
  pasoActual: { borderColor: HOJA.azul, borderWidth: 1.5, backgroundColor: "#F8FAFF" },
  pasoRevisar: { borderColor: "#F59E0B", backgroundColor: "#FFFBEB" },
  enfocable: { outlineColor: HOJA.azul, outlineOffset: 2 } as any,
  numero: { width: 26, height: 26, borderRadius: 13, alignItems: "center", justifyContent: "center" },
  numeroTexto: { fontWeight: "800", fontSize: 13 },
  etiquetaActual: { alignSelf: "flex-start", fontSize: 11, fontWeight: "800", color: HOJA.azul, backgroundColor: "#DBEAFE", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, overflow: "hidden" },
  etiquetaRevisar: { alignSelf: "flex-start", fontSize: 11, fontWeight: "800", color: "#B45309", backgroundColor: "#FEF3C7", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, overflow: "hidden" },
  texto: { color: HOJA.tinta, fontSize: 14, lineHeight: 21, maxWidth: 560 },
  notaColgada: { marginLeft: 36 },
  nota: { paddingLeft: 10, paddingVertical: 2, borderLeftWidth: 3, borderLeftColor: "#BFDBFE", gap: 4 },
  notaTexto: { color: HOJA.tinta2, fontSize: 13, lineHeight: 19 },
  chip: { flexDirection: "row", alignItems: "center", gap: 4, alignSelf: "flex-start", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10 },
  chipTexto: { fontSize: 11, fontWeight: "800" },
  sinEnergia: { color: "#92400E", fontSize: 13 },
  porQue: { flexDirection: "row", alignItems: "center", gap: 2, alignSelf: "flex-start", minHeight: 26, paddingHorizontal: 4, marginLeft: -4, borderRadius: 6, cursor: "pointer" } as any,
  porQueHover: { backgroundColor: "#EFF6FF" },
  porQueTexto: { color: HOJA.azul, fontWeight: "700", fontSize: 13 },
  explicacion: { color: HOJA.tinta2, fontSize: 13, lineHeight: 19, backgroundColor: "#EFF6FF", padding: 10, borderRadius: 8 },
  fuente: { color: HOJA.tinta3, fontSize: 12 },
  hechos: { flexDirection: "row", alignItems: "center", justifyContent: "space-between", paddingHorizontal: 12, paddingVertical: 9, borderRadius: HOJA.radio, backgroundColor: "#ECFDF5", borderWidth: 1, borderColor: "#A7F3D0", cursor: "pointer" } as any,
  hechosHover: { backgroundColor: "#D1FAE5" },
  hechosTexto: { color: "#047857", fontWeight: "700", fontSize: 13 },
  hechosAccion: { color: "#047857", fontSize: 12, fontWeight: "600" },
  guia: { minHeight: 36, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: HOJA.azul, cursor: "pointer" } as any,
  guiaHover: { backgroundColor: "#1E40AF" },
  guiaActiva: { backgroundColor: "#DBEAFE" },
  guiaTexto: { color: "#fff", fontWeight: "800", fontSize: 13 },
  guiaTextoActiva: { color: HOJA.azul },
  fueraDeOrden: { alignSelf: "flex-start", fontSize: 11, fontWeight: "800", color: "#B45309", backgroundColor: "#FEF3C7", paddingHorizontal: 7, paddingVertical: 2, borderRadius: 10, overflow: "hidden" },
  simular: { alignSelf: "flex-start", minHeight: 30, justifyContent: "center", paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "#FCA5A5", backgroundColor: "#FEF2F2", cursor: "pointer" } as any,
  simularHover: { backgroundColor: "#FEE2E2" },
  simularTexto: { color: "#B91C1C", fontWeight: "700", fontSize: 13 },
  aviso: { color: HOJA.tinta3, fontSize: 12, textAlign: "center", lineHeight: 17 },
  boton: { minHeight: 40, borderRadius: 8, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FCD34D", backgroundColor: "#FEF3C7", cursor: "pointer" } as any,
  botonTexto: { color: "#B45309", fontWeight: "700" },
});
