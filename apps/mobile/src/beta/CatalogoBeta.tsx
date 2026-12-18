import React, { useMemo, useState } from "react";
import { useEsperado } from "../topology-app/utils/useEsperado";
import { Linking, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { ChevronLeft, MessageSquare } from "lucide-react-native";
import { confirmar } from "../lib/confirm";
import { enviar, type Pendiente, type Usuario } from "./api";
import { catalogoBeta, type ModeloBeta } from "./catalogo";
import { insignia } from "./estadoFicha";
import ImagePreview from "../topology-app/components/ImagePreview";
import InsigniaNueva from "../topology-app/components/InsigniaNueva";
import { useUiStore } from "../topology-app/store/uiStore";

type Filtro = "TODAS" | "NUEVAS" | "EN_REVISION" | "VALIDADA" | "RECHAZADA";
const FILTROS: { id: Filtro; texto: string }[] = [
  { id: "TODAS", texto: "Todas" }, { id: "NUEVAS", texto: "Nuevas" }, { id: "EN_REVISION", texto: "En revisión" },
  { id: "VALIDADA", texto: "Validadas" }, { id: "RECHAZADA", texto: "Rechazadas" },
];

const normalizar = (t: string) => t.normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
const modelos = Object.values(catalogoBeta.deviceModels);
const clasificacion = new Map(catalogoBeta.classifications.map(c => [c.id, c.label]));

interface Props {
  usuario: Usuario | null;
  onComentar: (slug: string) => void;
  onDecision: () => void;
}

/** Catálogo de la beta: todas las fichas con su estado, para revisarlas y comentarlas. */
export default function CatalogoBeta({ usuario, onComentar, onDecision }: Props) {
  const [buscar, setBuscar] = useState("");
  const buscarEsperado = useEsperado(buscar);
  const [filtro, setFiltro] = useState<Filtro>("TODAS");
  const [abierta, setAbierta] = useState<string | null>(null);
  const pendientes = useMemo(() => new Map((usuario?.pendientes ?? []).map(p => [p.ficha, p])), [usuario]);
  const fichasVistas = useUiStore(s => s.fichasVistas);
  const marcarFichaVista = useUiStore(s => s.marcarFichaVista);
  const abrir = (m: ModeloBeta) => { if (m.nuevaDesde) marcarFichaVista(m.id); setAbierta(m.id); };

  const lista = useMemo(() => {
    const q = normalizar(buscarEsperado.trim());
    return modelos.filter(m => (filtro === "TODAS" || (filtro === "NUEVAS" ? !!m.nuevaDesde : m.fichaEstado === filtro)) &&
      (!q || normalizar(`${m.name} ${m.brand} ${m.model} ${m.id}`).includes(q)))
      .sort((a, b) => (clasificacion.get(a.classificationId) ?? "").localeCompare(clasificacion.get(b.classificationId) ?? "", "es") || a.name.localeCompare(b.name, "es"));
  }, [buscarEsperado, filtro]);

  const modelo = abierta ? catalogoBeta.deviceModels[abierta] : undefined;
  if (modelo) {
    return <DetalleFicha modelo={modelo} pendiente={pendientes.get(modelo.id)} usuario={usuario}
      onVolver={() => setAbierta(null)} onComentar={() => onComentar(modelo.id)} onDecision={onDecision} />;
  }

  return <View style={{ flex: 1 }}>
    <View style={styles.barra}>
      <TextInput value={buscar} onChangeText={setBuscar} placeholder="Buscar por nombre, marca o modelo" placeholderTextColor="#9CA3AF"
        accessibilityLabel="Buscar en el catálogo" style={styles.buscar} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 6 }}>
        {FILTROS.map(f => <TouchableOpacity key={f.id} onPress={() => setFiltro(f.id)} accessibilityRole="button" accessibilityState={{ selected: filtro === f.id }}
          style={[styles.chip, filtro === f.id && styles.chipActivo]}>
          <Text style={[styles.chipTexto, filtro === f.id && styles.chipTextoActivo]}>{f.texto}</Text>
        </TouchableOpacity>)}
      </ScrollView>
    </View>
    <ScrollView contentContainerStyle={{ padding: 12, gap: 8 }}>
      <Text style={styles.nota}>{lista.length} de {modelos.length} fichas. Toca una para ver sus datos y comentarla.</Text>
      {lista.map(m => {
        const i = insignia(m, pendientes.get(m.id));
        return <Pressable key={m.id} onPress={() => abrir(m)} accessibilityRole="button" testID={`catalogo-${m.id}`} style={styles.fila}>
          {m.photo ? <ImagePreview uri={m.photo} accessibilityLabel={`Foto de ${m.name}`} imageStyle={styles.foto} compact testID={`catalogo-foto-${m.id}`}
            alternativa={<View style={[styles.foto, styles.sinFoto]}><Text style={styles.sinFotoTexto}>{catalogoBeta.fichas[m.id]?.sigla ?? "?"}</Text></View>} /> : <View style={[styles.foto, styles.sinFoto]}><Text style={styles.sinFotoTexto}>{catalogoBeta.fichas[m.id]?.sigla ?? "?"}</Text></View>}
          <View style={{ flex: 1, gap: 2 }}>
            <Text style={styles.nombre} numberOfLines={2}>{m.name}</Text>
            <Text style={styles.sub} numberOfLines={1}>{m.brand} · {m.model} · {clasificacion.get(m.classificationId)}</Text>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
              {m.nuevaDesde && !fichasVistas.includes(m.id) ? <InsigniaNueva /> : null}
              <Text style={[styles.insignia, { color: i.color, backgroundColor: i.fondo }]} numberOfLines={1}>{i.texto}</Text>
              {m.generico ? <Text style={[styles.insignia, { color: "#374151", backgroundColor: "#F3F4F6" }]}>Genérico</Text> : null}
            </View>
          </View>
        </Pressable>;
      })}
    </ScrollView>
  </View>;
}

interface DetalleProps {
  modelo: ModeloBeta;
  pendiente?: Pendiente;
  usuario: Usuario | null;
  onVolver: () => void;
  onComentar: () => void;
  onDecision: () => void;
}

function DetalleFicha({ modelo, pendiente, usuario, onVolver, onComentar, onDecision }: DetalleProps) {
  const ficha = catalogoBeta.fichas[modelo.id];
  const i = insignia(modelo, pendiente);
  const [rechazando, setRechazando] = useState(false);
  const [motivo, setMotivo] = useState("");
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const puedeDecidir = !!usuario?.validador && modelo.fichaEstado === "EN_REVISION" && !pendiente;

  const decidir = async (decision: "VALIDAR" | "RECHAZAR") => {
    if (decision === "VALIDAR" && !confirmar(`¿Validar la ficha de ${modelo.model}? Se revisa antes de publicarla.`)) return;
    setEnviando(true);
    const r = await enviar("/api/validacion", { ficha: modelo.id, decision, motivo: decision === "RECHAZAR" ? motivo : undefined });
    setEnviando(false);
    if (r.ok) {
      setMensaje({ ok: true, texto: decision === "VALIDAR" ? "Validación registrada. Se publica cuando se apruebe." : "Rechazo registrado. Se publica cuando se apruebe." });
      setRechazando(false);
      onDecision();
    } else setMensaje({ ok: false, texto: r.mensaje });
  };

  const abrirFuente = () => {
    if (modelo.source?.startsWith("https://")) Linking.openURL(modelo.source);
  };

  return <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }}>
    <TouchableOpacity onPress={onVolver} accessibilityRole="button" style={styles.volver}>
      <ChevronLeft size={18} color="#1D4ED8" /><Text style={{ color: "#1D4ED8", fontWeight: "700" }}>Catálogo</Text>
    </TouchableOpacity>
    {modelo.photo ? <ImagePreview uri={modelo.photo} accessibilityLabel={`Foto de ${modelo.name}`} imageStyle={styles.fotoGrande} style={{ alignSelf: "stretch" }} testID="ficha-foto" /> : null}
    <Text style={styles.titulo}>{modelo.name}</Text>
    <Text style={styles.sub}>{modelo.brand} · {modelo.model} · {clasificacion.get(modelo.classificationId)}</Text>
    <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 4 }}>
      <Text style={[styles.insignia, { color: i.color, backgroundColor: i.fondo }]}>{i.texto}</Text>
      {modelo.generico ? <Text style={[styles.insignia, { color: "#374151", backgroundColor: "#F3F4F6" }]}>Genérico</Text> : null}
    </View>
    {modelo.fichaEstado === "RECHAZADA" && modelo.motivoRechazo ? <Text style={styles.motivo}>Motivo: {modelo.motivoRechazo}{modelo.validadoPor ? ` (${modelo.validadoPor})` : ""}</Text> : null}

    {mensaje ? <Text style={[styles.mensaje, { color: mensaje.ok ? "#065F46" : "#991B1B", backgroundColor: mensaje.ok ? "#ECFDF5" : "#FEF2F2" }]}>{mensaje.texto}</Text> : null}

    <TouchableOpacity onPress={onComentar} accessibilityRole="button" style={[styles.boton, styles.botonSecundario]} testID="ficha-comentar">
      <MessageSquare size={16} color="#1D4ED8" /><Text style={styles.botonSecundarioTexto}>Comentar esta ficha</Text>
    </TouchableOpacity>

    {puedeDecidir ? <View style={styles.caja}>
      <Text style={styles.seccion}>Eres validador</Text>
      <Text style={styles.sub}>Revisa los datos contra el equipo real. Tu decisión queda a nombre de {usuario?.nombre} y se publica cuando se apruebe.</Text>
      {rechazando ? <>
        <TextInput value={motivo} onChangeText={setMotivo} multiline maxLength={1000} placeholder="¿Qué está mal o qué falta?" placeholderTextColor="#9CA3AF"
          accessibilityLabel="Motivo del rechazo" style={[styles.buscar, { minHeight: 80, textAlignVertical: "top" }]} />
        <View style={{ flexDirection: "row", gap: 8 }}>
          <TouchableOpacity onPress={() => setRechazando(false)} style={[styles.boton, styles.botonSecundario, { flex: 1 }]}><Text style={styles.botonSecundarioTexto}>Cancelar</Text></TouchableOpacity>
          <TouchableOpacity disabled={enviando || !motivo.trim()} onPress={() => decidir("RECHAZAR")} style={[styles.boton, { flex: 1, backgroundColor: "#B91C1C", opacity: enviando || !motivo.trim() ? 0.5 : 1 }]}>
            <Text style={styles.botonTexto}>Enviar rechazo</Text>
          </TouchableOpacity>
        </View>
      </> : <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchableOpacity disabled={enviando} onPress={() => decidir("VALIDAR")} testID="ficha-validar" style={[styles.boton, { flex: 1, backgroundColor: "#047857", opacity: enviando ? 0.5 : 1 }]}>
          <Text style={styles.botonTexto}>Validar</Text>
        </TouchableOpacity>
        <TouchableOpacity disabled={enviando} onPress={() => setRechazando(true)} testID="ficha-rechazar" style={[styles.boton, { flex: 1, backgroundColor: "#B91C1C", opacity: enviando ? 0.5 : 1 }]}>
          <Text style={styles.botonTexto}>Rechazar</Text>
        </TouchableOpacity>
      </View>}
    </View> : null}

    {modelo.specifications?.length ? <View style={styles.caja}>
      <Text style={styles.seccion}>Especificaciones</Text>
      {modelo.specifications.map((e, n) => <Text key={n} style={styles.linea}>• {e}</Text>)}
    </View> : null}

    {ficha ? <View style={styles.caja}>
      <Text style={styles.seccion}>Puertos ({ficha.puertos.length})</Text>
      {ficha.puertos.map(p => <Text key={p.id} style={styles.linea}>
        {p.nombre}{p.polaridad ? ` (${p.polaridad === "+" ? "+" : "−"})` : ""} · {p.conector.familia}{p.conector.genero ? ` ${p.conector.genero}` : ""} · {p.id}
      </Text>)}
    </View> : null}

    {modelo.source ? <Text style={styles.fuente} onPress={abrirFuente} accessibilityRole="link">Fuente: {modelo.source}</Text> : null}
  </ScrollView>;
}

const styles = StyleSheet.create({
  barra: { padding: 12, gap: 8, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  buscar: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, backgroundColor: "#fff", color: "#111827" },
  chip: { minHeight: 36, paddingHorizontal: 12, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: "#D1D5DB", backgroundColor: "#fff" },
  chipActivo: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  chipTexto: { color: "#374151", fontWeight: "600" },
  chipTextoActivo: { color: "#fff" },
  nota: { color: "#6B7280", fontSize: 12 },
  fila: { flexDirection: "row", gap: 10, padding: 10, backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", minHeight: 76 },
  foto: { width: 56, height: 56, borderRadius: 8, backgroundColor: "#F9FAFB" },
  sinFoto: { alignItems: "center", justifyContent: "center", backgroundColor: "#E0E7FF" },
  sinFotoTexto: { fontWeight: "800", color: "#3730A3" },
  nombre: { fontWeight: "700", color: "#111827", fontSize: 14 },
  sub: { color: "#6B7280", fontSize: 12 },
  insignia: { fontSize: 11, fontWeight: "700", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999, overflow: "hidden", maxWidth: "100%" },
  volver: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 44, alignSelf: "flex-start" },
  fotoGrande: { width: "100%", height: 200, borderRadius: 10, backgroundColor: "#fff" },
  titulo: { fontSize: 17, fontWeight: "800", color: "#111827" },
  motivo: { color: "#991B1B" },
  mensaje: { padding: 10, borderRadius: 8 },
  caja: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, gap: 6 },
  seccion: { fontWeight: "800", color: "#111827" },
  linea: { color: "#374151", fontSize: 13 },
  fuente: { color: "#1D4ED8", fontSize: 12 },
  boton: { minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, paddingHorizontal: 12 },
  botonTexto: { color: "#fff", fontWeight: "700" },
  botonSecundario: { borderWidth: 1, borderColor: "#BFDBFE", backgroundColor: "#EFF6FF" },
  botonSecundarioTexto: { color: "#1D4ED8", fontWeight: "700" },
});
