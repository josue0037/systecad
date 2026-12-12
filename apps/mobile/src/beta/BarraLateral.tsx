import React from "react";
import { StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { BookOpen, CircleHelp, Lightbulb, LogOut, MapPin, MessageSquare, PanelLeftClose, PanelLeftOpen, Ruler, Share2, Sparkles } from "lucide-react-native";

export type Seccion = "lienzo" | "escala" | "nodos" | "catalogo" | "feedback";

interface Props {
  seccion: Seccion;
  onSeccion: (s: Seccion) => void;
  plegada: boolean;
  /** En tablet la barra va siempre plegada: no se muestra el botón para desplegarla. */
  puedePlegar?: boolean;
  onPlegar: () => void;
  ejemplo: boolean;
  onVerEjemplo: () => void;
  hayNovedades: boolean;
  onNovedades: () => void;
  onTutorial: () => void;
  usuario: string | null;
  onCerrarSesion: () => void;
}

const SECCIONES: { id: Seccion; texto: string; Icono: typeof Share2; sub?: boolean }[] = [
  { id: "lienzo", texto: "Lienzo", Icono: Share2 },
  { id: "escala", texto: "Escala real", Icono: Ruler, sub: true },
  { id: "nodos", texto: "Mis nodos", Icono: MapPin },
  { id: "catalogo", texto: "Catálogo", Icono: BookOpen },
  { id: "feedback", texto: "Feedback", Icono: MessageSquare },
];

/** Escritorio: navegación a la izquierda, plegable a solo íconos para dejarle espacio al lienzo. */
export default function BarraLateral({ seccion, onSeccion, plegada, puedePlegar = true, onPlegar, ejemplo, onVerEjemplo, hayNovedades, onNovedades, onTutorial, usuario, onCerrarSesion }: Props) {
  const Plegar = plegada ? PanelLeftOpen : PanelLeftClose;
  const Item = ({ texto, Icono, activa, onPress, color = "#475569", id, sub, punto }: {
    texto: string; Icono: typeof Share2; activa?: boolean; onPress: () => void; color?: string; id: string; sub?: boolean; punto?: boolean;
  }) => <TouchableOpacity onPress={onPress} accessibilityRole="button" accessibilityLabel={texto} accessibilityState={{ selected: !!activa }} testID={id}
    // @ts-expect-error title solo existe en web: muestra el nombre al pasar el mouse con la barra plegada
    title={plegada ? texto : undefined}
    style={[styles.item, plegada && styles.itemPlegado, sub && !plegada && styles.sub, activa && styles.activa]}>
    <Icono size={sub ? 16 : 18} color={activa ? "#1D4ED8" : color} />
    {plegada ? null : <Text style={[styles.texto, sub && styles.textoSub, { color: activa ? "#1D4ED8" : color }]} numberOfLines={1}>{texto}</Text>}
    {punto ? <View style={[styles.punto, plegada && styles.puntoPlegado]} /> : null}
  </TouchableOpacity>;

  return (
    <View style={[styles.barra, { width: plegada ? 64 : 220 }]} testID="barra-lateral" accessibilityRole="menu">
      {puedePlegar ? <TouchableOpacity onPress={onPlegar} accessibilityRole="button" testID="barra-plegar"
        accessibilityLabel={plegada ? "Mostrar barra lateral" : "Plegar barra lateral"} style={[styles.item, plegada && styles.itemPlegado]}>
        <Plegar size={18} color="#64748B" />
        {plegada ? null : <Text style={[styles.texto, { color: "#64748B" }]}>Plegar</Text>}
      </TouchableOpacity> : null}
      <View style={styles.grupo}>
        {SECCIONES.map(s => <Item key={s.id} texto={s.texto} Icono={s.Icono} sub={s.sub} id={`barra-${s.id}`}
          activa={seccion === s.id} onPress={() => onSeccion(s.id)} />)}
      </View>
      <View style={{ flex: 1 }} />
      <View style={styles.grupo}>
        {ejemplo ? null : <Item texto="Ver ejemplo" Icono={Lightbulb} color="#B45309" onPress={onVerEjemplo} id="barra-ejemplo" />}
        <Item texto="Novedades" Icono={Sparkles} color="#1D4ED8" onPress={onNovedades} id="barra-novedades" punto={hayNovedades} />
        <Item texto="Tutorial" Icono={CircleHelp} onPress={onTutorial} id="barra-tutorial" />
        {usuario && !plegada ? <Text style={styles.usuario} numberOfLines={1}>{usuario}</Text> : null}
        <Item texto="Cerrar sesión" Icono={LogOut} onPress={onCerrarSesion} id="barra-salir" />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  barra: { backgroundColor: "#fff", borderRightWidth: 1, borderRightColor: "#E5E7EB", paddingVertical: 8, paddingHorizontal: 8, gap: 8 },
  grupo: { gap: 2 },
  item: { flexDirection: "row", alignItems: "center", gap: 10, minHeight: 44, paddingHorizontal: 12, borderRadius: 8 },
  itemPlegado: { justifyContent: "center", paddingHorizontal: 0 },
  sub: { paddingLeft: 30, minHeight: 38 },
  activa: { backgroundColor: "#EFF6FF" },
  texto: { fontWeight: "700", fontSize: 14 },
  textoSub: { fontSize: 13 },
  usuario: { fontSize: 12, color: "#6B7280", paddingHorizontal: 12, paddingTop: 6 },
  punto: { width: 9, height: 9, borderRadius: 5, backgroundColor: "#2563EB", marginLeft: "auto" },
  puntoPlegado: { position: "absolute", top: 8, right: 10, marginLeft: 0 },
});
