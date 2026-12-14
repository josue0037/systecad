// Dos versiones de un nodo lado a lado, como un diff de código: a la
// izquierda cómo está y a la derecha cómo quedaría. Lo agregado va en verde
// (solo a la derecha), lo quitado en rojo (solo a la izquierda) y lo que
// cambió en ámbar (en las dos). Tocar una pieza la marca en ambos lados.
import React, { useState } from "react";
import { ScrollView, StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import Svg, { G, Path, Rect, Text as SvgText } from "react-native-svg";
import { ZoomIn, ZoomOut } from "lucide-react-native";
import type { ComparacionNodo, EsquemaNodo, MarcaComparacion, PiezaNodo } from "@compuzells/core";

export type Lado = "antes" | "despues";
/** "equipo:r1" */
export type Seleccion = string | null;

const PINTA: Record<MarcaComparacion | "igual", { fondo: string; borde: string; texto: string }> = {
  agregado: { fondo: "#DCFCE7", borde: "#15803D", texto: "#14532D" },
  quitado: { fondo: "#FEE2E2", borde: "#B91C1C", texto: "#7F1D1D" },
  cambiado: { fondo: "#FEF3C7", borde: "#B45309", texto: "#78350F" },
  igual: { fondo: "#FFFFFF", borde: "#9CA3AF", texto: "#111827" },
};
const GRUPO_IGUAL = { fondo: "rgba(243,244,246,0.55)", borde: "#D1D5DB", texto: "#374151" };
const SELECCION = "#2563EB";

const LETRA = "system-ui, -apple-system, Segoe UI, Roboto, sans-serif";
const recortar = (s: string, max: number) => (s.length > max ? `${s.slice(0, max - 1)}…` : s);

function Esquema({ esquema, marcas, escala, seleccion, onElegir, testID }: {
  esquema: EsquemaNodo; marcas: ComparacionNodo["marcas"]; escala: number;
  seleccion: Seleccion; onElegir: (s: Seleccion) => void; testID: string;
}) {
  const marca = (pieza: PiezaNodo, id: string): MarcaComparacion | "igual" => marcas[pieza][id] ?? "igual";
  const elegir = (clave: string) => onElegir(seleccion === clave ? null : clave);
  const cajas = esquema.cajas;
  const cables = [...esquema.cables].sort((a, b) => (marca("cable", a.id) === "igual" ? 0 : 1) - (marca("cable", b.id) === "igual" ? 0 : 1));
  return <Svg width={esquema.ancho * escala} height={esquema.alto * escala} viewBox={`0 0 ${esquema.ancho} ${esquema.alto}`} testID={testID}>
    {cajas.filter(c => c.pieza !== "equipo").map(c => {
      const m = marca(c.pieza, c.id);
      const p = m === "igual" ? GRUPO_IGUAL : PINTA[m];
      const sel = seleccion === `${c.pieza}:${c.id}`;
      return <G key={`${c.pieza}:${c.id}`} onPress={() => elegir(`${c.pieza}:${c.id}`)}>
        <Rect x={c.x} y={c.y} width={c.w} height={c.h} rx={10} fill={p.fondo} fillOpacity={m === "igual" ? 1 : 0.55}
          stroke={sel ? SELECCION : p.borde} strokeWidth={sel ? 4 : m === "igual" ? 1.5 : 3} strokeDasharray={c.pieza === "edificio" && m === "igual" ? "6 4" : undefined} />
        <SvgText fontFamily={LETRA} x={c.x + 10} y={c.y + 20} fontSize={13} fontWeight="700" fill={p.texto}>
          {`${c.pieza === "edificio" ? "Edificio" : "▣"} ${recortar(c.titulo, Math.max(8, Math.floor(c.w / 8)))}${m === "igual" ? "" : m === "agregado" ? "  (nuevo)" : m === "quitado" ? "  (se quita)" : "  (cambió)"}`}
        </SvgText>
      </G>;
    })}
    {cables.map(k => {
      const m = marca("cable", k.id);
      const sel = seleccion === `cable:${k.id}`;
      const mx = (k.x1 + k.x2) / 2, my = (k.y1 + k.y2) / 2;
      const largo = Math.hypot(k.x2 - k.x1, k.y2 - k.y1) || 1;
      const cx = mx - ((k.y2 - k.y1) / largo) * k.curva, cy = my + ((k.x2 - k.x1) / largo) * k.curva;
      const d = `M ${k.x1} ${k.y1} Q ${cx} ${cy} ${k.x2} ${k.y2}`;
      const color = sel ? SELECCION : m === "igual" ? "#9CA3AF" : PINTA[m].borde;
      return <G key={`cable:${k.id}`} onPress={() => elegir(`cable:${k.id}`)}>
        <Path d={d} stroke="transparent" strokeWidth={14} fill="none" />
        <Path d={d} stroke={color} strokeWidth={m === "igual" && !sel ? 1.6 : 4} fill="none" strokeDasharray={m === "quitado" ? "8 5" : undefined} />
      </G>;
    })}
    {cajas.filter(c => c.pieza === "equipo").map(c => {
      const m = marca("equipo", c.id);
      const p = PINTA[m];
      const sel = seleccion === `equipo:${c.id}`;
      const nota = m === "agregado" ? "Nuevo" : m === "quitado" ? "Se quita" : m === "cambiado" ? "Cambió" : "";
      return <G key={`equipo:${c.id}`} onPress={() => elegir(`equipo:${c.id}`)}>
        <Rect x={c.x} y={c.y} width={c.w} height={c.h} rx={8} fill={p.fondo} stroke={sel ? SELECCION : p.borde} strokeWidth={sel ? 4 : m === "igual" ? 1.2 : 2.5} />
        <SvgText fontFamily={LETRA} x={c.x + 8} y={c.y + 20} fontSize={12.5} fontWeight="700" fill={p.texto}>{recortar(c.titulo, 23)}</SvgText>
        <SvgText fontFamily={LETRA} x={c.x + 8} y={c.y + 40} fontSize={11} fill={p.texto}>{recortar([nota, c.detalle].filter(Boolean).join(" · "), 27)}</SvgText>
      </G>;
    })}
  </Svg>;
}

/** Leyenda de colores de la comparación. */
export function LeyendaComparacion({ lienzo = false }: { lienzo?: boolean } = {}) {
  const item = (m: MarcaComparacion, texto: string) => <View style={styles.leyendaItem}>
    <View style={[styles.muestra, { backgroundColor: PINTA[m].fondo, borderColor: PINTA[m].borde }]} /><Text style={styles.meta}>{texto}</Text>
  </View>;
  return <View style={styles.leyenda} testID="comparacion-leyenda">
    {item("agregado", "Se agrega")}{item("quitado", "Se quita")}{item("cambiado", "Cambia (serie, configuración, puerto…)")}
    <Text style={styles.meta}>{lienzo ? "Toca un equipo o un cable para ver sus datos; abajo está la lista de cambios." : "Toca una pieza para ver qué le cambió."}</Text>
  </View>;
}

const ZOOMS = [1, 1.5, 2, 3];

export function DiagramasLadoALado({ antes, despues, etiquetaAntes, etiquetaDespues, marcas, seleccion, onElegir }: {
  antes: EsquemaNodo; despues: EsquemaNodo; etiquetaAntes: string; etiquetaDespues: string;
  marcas: ComparacionNodo["marcas"]; seleccion: Seleccion; onElegir: (s: Seleccion) => void;
}) {
  const { width } = useWindowDimensions();
  const juntos = width >= 900;
  const [anchoPanel, setAnchoPanel] = useState(0);
  const [zoom, setZoom] = useState(0);
  const mayor = Math.max(antes.ancho, despues.ancho);
  // los dos lados a la misma escala, para que se puedan comparar a ojo
  // nunca tan chico que no se lea: si no cabe, se desliza de lado
  const escala = anchoPanel > 0 ? Math.max(0.7, Math.min(1.1, (anchoPanel - 4) / mayor)) * ZOOMS[zoom] : 0;
  const panel = (lado: Lado, etiqueta: string, esquema: EsquemaNodo) => <View style={[styles.panel, juntos && { flex: 1 }]}
    onLayout={lado === "antes" ? e => setAnchoPanel(Math.round(e.nativeEvent.layout.width)) : undefined}>
    <View style={[styles.panelCabeza, { backgroundColor: lado === "antes" ? "#FEF2F2" : "#F0FDF4" }]}>
      <Text style={[styles.panelTitulo, { color: lado === "antes" ? "#991B1B" : "#166534" }]}>{lado === "antes" ? "−" : "+"} {etiqueta}</Text>
    </View>
    <ScrollView horizontal contentContainerStyle={{ padding: 2 }}>
      {escala > 0 ? <Esquema esquema={esquema} marcas={marcas} escala={escala} seleccion={seleccion} onElegir={onElegir} testID={`diagrama-${lado}`} /> : <View style={{ height: 120 }} />}
    </ScrollView>
  </View>;
  return <View style={{ gap: 8 }}>
    <View style={styles.barra}>
      <LeyendaComparacion />
      <View style={{ flexDirection: "row", gap: 6 }}>
        <TouchableOpacity onPress={() => setZoom(Math.max(0, zoom - 1))} disabled={zoom === 0} accessibilityRole="button" accessibilityLabel="Alejar"
          style={[styles.zoom, zoom === 0 && { opacity: 0.4 }]} testID="comparacion-alejar"><ZoomOut size={18} color="#374151" /></TouchableOpacity>
        <TouchableOpacity onPress={() => setZoom(Math.min(ZOOMS.length - 1, zoom + 1))} disabled={zoom === ZOOMS.length - 1} accessibilityRole="button" accessibilityLabel="Acercar"
          style={[styles.zoom, zoom === ZOOMS.length - 1 && { opacity: 0.4 }]} testID="comparacion-acercar"><ZoomIn size={18} color="#374151" /></TouchableOpacity>
      </View>
    </View>
    <View style={{ flexDirection: juntos ? "row" : "column", gap: 10 }}>
      {panel("antes", etiquetaAntes, antes)}
      {panel("despues", etiquetaDespues, despues)}
    </View>
  </View>;
}

const styles = StyleSheet.create({
  barra: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: 8 },
  leyenda: { flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: 10, flexShrink: 1 },
  leyendaItem: { flexDirection: "row", alignItems: "center", gap: 4 },
  muestra: { width: 14, height: 14, borderRadius: 3, borderWidth: 2 },
  meta: { color: "#6B7280", fontSize: 12 },
  panel: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", overflow: "hidden" },
  panelCabeza: { paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  panelTitulo: { fontWeight: "800" },
  zoom: { width: 40, height: 40, borderRadius: 8, borderWidth: 1, borderColor: "#D1D5DB", alignItems: "center", justifyContent: "center", backgroundColor: "#fff" },
});
