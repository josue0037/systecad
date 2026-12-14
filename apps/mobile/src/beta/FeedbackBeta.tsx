import React, { useCallback, useEffect, useState } from "react";
import { Platform, ScrollView, StyleSheet, Switch, Text, TextInput, TouchableOpacity, View } from "react-native";
import { enviar, type Usuario } from "./api";
import { catalogoBeta } from "./catalogo";
import { instantanea } from "./sesion";
import Turnstile, { SITEKEY } from "./Turnstile";
import { abrir } from "./TutorialBeta";

const TIPOS = [
  { id: "error", texto: "Algo falla" },
  { id: "sugerencia", texto: "Sugerencia" },
  { id: "falta-equipo", texto: "Falta un equipo" },
  { id: "ficha-incorrecta", texto: "Ficha incorrecta" },
] as const;
type Tipo = typeof TIPOS[number]["id"];
const MAX_TEXTO = 2000;
const MAX_TOPOLOGIA = 40000;

interface Props {
  usuario: Usuario | null;
  ficha: string | null;
  onQuitarFicha: () => void;
}

function dispositivo() {
  if (Platform.OS !== "web" || typeof navigator === "undefined") return Platform.OS;
  return `${window.innerWidth}x${window.innerHeight} · ${navigator.userAgent}`.slice(0, 300);
}

/**
 * Comentarios de los técnicos. Quién los manda lo decide el servidor con la
 * sesión (Google + lista de técnicos del servidor): aquí solo se muestra, no se puede escribir.
 */
export default function FeedbackBeta({ usuario, ficha, onQuitarFicha }: Props) {
  const [tipo, setTipo] = useState<Tipo>(ficha ? "ficha-incorrecta" : "error");
  const [texto, setTexto] = useState("");
  const [adjuntar, setAdjuntar] = useState(true);
  const [token, setToken] = useState<string | null>(null);
  const [vuelta, setVuelta] = useState(0);
  const [enviando, setEnviando] = useState(false);
  const [mensaje, setMensaje] = useState<{ ok: boolean; texto: string } | null>(null);
  const alToken = useCallback((t: string | null) => setToken(t), []);
  useEffect(() => { if (ficha) setTipo("ficha-incorrecta"); }, [ficha]);
  const modelo = ficha ? catalogoBeta.deviceModels[ficha] : undefined;
  const falta = !texto.trim() ? "Escribe tu comentario." : SITEKEY && !token ? "Espera la verificación anti-bots." : null;

  const mandar = async () => {
    if (falta) return;
    setEnviando(true);
    setMensaje(null);
    const topo = adjuntar ? instantanea() : undefined;
    const cabe = topo && JSON.stringify(topo).length <= MAX_TOPOLOGIA;
    const r = await enviar("/api/feedback", {
      tipo, texto: texto.trim(), ficha: ficha ?? undefined, pantalla: "beta",
      dispositivo: dispositivo(), turnstile: token ?? undefined, topologia: cabe ? topo : undefined,
    });
    setEnviando(false);
    // cada token de Turnstile sirve una sola vez: se pide otro
    setToken(null);
    setVuelta(v => v + 1);
    if (r.ok) {
      setTexto("");
      setMensaje({ ok: true, texto: topo && !cabe ? "¡Gracias! Lo recibimos (la topología era muy grande para adjuntarla)." : "¡Gracias! Lo recibimos." });
    } else setMensaje({ ok: false, texto: r.mensaje });
  };

  return <ScrollView contentContainerStyle={{ padding: 12, gap: 12 }} keyboardShouldPersistTaps="handled">
    <Text style={styles.titulo}>Feedback</Text>
    <Text style={styles.sub}>Cuéntanos qué falla, qué falta o qué ficha está mal. Cada comentario se guarda con el nombre y el correo de tu sesión.</Text>

    <View style={styles.quien} testID="feedback-quien">
      <Text style={styles.etiqueta}>Envías como</Text>
      <Text style={{ color: "#111827", fontWeight: "700" }}>{usuario ? usuario.nombre : "Sin sesión"}</Text>
      {usuario && usuario.nombre !== usuario.correo ? <Text style={styles.sub}>{usuario.correo}</Text> : null}
    </View>

    <View style={{ gap: 4 }}>
      <Text style={styles.etiqueta}>Tipo</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {TIPOS.map(t => <TouchableOpacity key={t.id} onPress={() => setTipo(t.id)} accessibilityRole="button" accessibilityState={{ selected: tipo === t.id }}
          style={[styles.chip, tipo === t.id && styles.chipActivo]}>
          <Text style={[styles.chipTexto, tipo === t.id && { color: "#fff" }]}>{t.texto}</Text>
        </TouchableOpacity>)}
      </View>
    </View>

    {modelo ? <View style={styles.ficha}>
      <Text style={{ flex: 1, color: "#1E3A8A" }} numberOfLines={2}>Sobre la ficha: {modelo.model} · {modelo.brand}</Text>
      <TouchableOpacity onPress={onQuitarFicha} style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 8 }}><Text style={{ color: "#1D4ED8", fontWeight: "700" }}>Quitar</Text></TouchableOpacity>
    </View> : <Text style={styles.sub}>Para comentar una ficha, ábrela en Catálogo y toca "Comentar esta ficha".</Text>}

    <View style={{ gap: 4 }}>
      <Text style={styles.etiqueta}>Comentario</Text>
      <TextInput value={texto} onChangeText={setTexto} multiline maxLength={MAX_TEXTO} placeholder="¿Qué pasó o qué propones?" placeholderTextColor="#9CA3AF"
        accessibilityLabel="Comentario" style={[styles.entrada, { minHeight: 120, textAlignVertical: "top" }]} testID="feedback-texto" />
      <Text style={[styles.sub, { alignSelf: "flex-end" }]}>{texto.length}/{MAX_TEXTO}</Text>
    </View>

    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Switch value={adjuntar} onValueChange={setAdjuntar} accessibilityLabel="Adjuntar mi topología" />
      <Text style={{ flex: 1, color: "#374151" }}>Adjuntar mi topología para reproducir el caso</Text>
    </View>

    <Turnstile key={vuelta} onToken={alToken} />

    {mensaje ? <Text testID="feedback-mensaje" style={[styles.mensaje, { color: mensaje.ok ? "#065F46" : "#991B1B", backgroundColor: mensaje.ok ? "#ECFDF5" : "#FEF2F2" }]}>{mensaje.texto}</Text> : null}

    <TouchableOpacity onPress={mandar} disabled={!!falta || enviando} accessibilityRole="button" testID="feedback-enviar"
      style={[styles.boton, (falta || enviando) && { opacity: 0.5 }]}>
      <Text style={styles.botonTexto}>{enviando ? "Enviando…" : "Enviar"}</Text>
    </TouchableOpacity>
    {falta && !enviando ? <Text style={styles.sub}>{falta}</Text> : null}
    <Text style={[styles.sub, { marginTop: 8 }]}>
      Consulta los <Text style={styles.enlace} accessibilityRole="link" onPress={() => abrir("/terminos")}>Términos de uso</Text> y
      el <Text style={styles.enlace} accessibilityRole="link" onPress={() => abrir("/privacidad")}>Aviso de privacidad</Text>.
    </Text>
  </ScrollView>;
}

const styles = StyleSheet.create({
  titulo: { fontSize: 18, fontWeight: "800", color: "#111827" },
  sub: { color: "#6B7280", fontSize: 13 },
  etiqueta: { fontSize: 13, fontWeight: "700", color: "#374151" },
  entrada: { borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, paddingHorizontal: 12, paddingVertical: 10, fontSize: 16, backgroundColor: "#fff", color: "#111827" },
  chip: { minHeight: 40, paddingHorizontal: 12, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: "#D1D5DB", backgroundColor: "#fff" },
  chipActivo: { backgroundColor: "#1D4ED8", borderColor: "#1D4ED8" },
  chipTexto: { color: "#374151", fontWeight: "600" },
  quien: { gap: 2, padding: 10, borderRadius: 8, backgroundColor: "#F3F4F6" },
  ficha: { flexDirection: "row", alignItems: "center", gap: 8, padding: 8, borderRadius: 8, backgroundColor: "#EFF6FF" },
  mensaje: { padding: 10, borderRadius: 8 },
  boton: { minHeight: 48, borderRadius: 8, alignItems: "center", justifyContent: "center", backgroundColor: "#1D4ED8" },
  botonTexto: { color: "#fff", fontWeight: "800", fontSize: 16 },
  enlace: { color: "#1D4ED8", textDecorationLine: "underline" },
});
