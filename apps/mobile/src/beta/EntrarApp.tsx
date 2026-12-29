// Pantalla de entrada de la app nativa: "Entrar con Google" y, la primera vez o
// cuando cambian, la casilla de los Términos de uso y el Aviso de privacidad.
// La beta web no la usa: allá se entra por la página /entrar.
import React, { useState } from "react";
import { ActivityIndicator, Linking, ScrollView, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { Square, SquareCheck } from "lucide-react-native";
import { credencialGoogle } from "../plataforma/googleApp";
import { colors } from "../theme";
import { guardarTokenApp, pedirBeta, urlBeta } from "./red";

type Estado = { paso: "inicio" } | { paso: "terminos"; credencial: string; version: string };

/** Mensaje claro para los errores de Google en Android (código 10: falta el cliente OAuth de Android o su huella). */
function mensajeGoogle(e: unknown): string {
  const codigo = String((e as { code?: unknown })?.code ?? "");
  if (codigo === "10" || codigo === "DEVELOPER_ERROR") return "Google no reconoce esta app todavía (código 10). Falta registrar su huella en Google Cloud; avísale al administrador.";
  if (codigo === "PLAY_SERVICES_NOT_AVAILABLE") return "Este teléfono necesita Google Play Services actualizado para entrar.";
  if (codigo === "IN_PROGRESS") return "Ya se está abriendo la ventana de Google.";
  return "No se pudo entrar con Google. Revisa tu conexión e intenta de nuevo.";
}

export default function EntrarApp({ onEntrar }: { onEntrar: () => void }) {
  const [estado, setEstado] = useState<Estado>({ paso: "inicio" });
  const [acepto, setAcepto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState("");

  const mandar = async (credencial: string, version?: string) => {
    const r = await pedirBeta("/api/sesion-app", {
      method: "POST",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify(version ? { credencial, acepto: version } : { credencial }),
    });
    const d = await r.json().catch(() => ({})) as { token?: string; error?: string; codigo?: string; terminos?: string };
    if (r.ok && d.token) { guardarTokenApp(d.token); onEntrar(); return; }
    if (r.status === 409 && d.codigo === "TERMINOS" && d.terminos) { setAcepto(false); setEstado({ paso: "terminos", credencial, version: d.terminos }); return; }
    setMensaje(d.error ?? `No se pudo entrar (HTTP ${r.status}).`);
  };

  const entrar = async () => {
    setMensaje(""); setOcupado(true);
    try {
      const c = await pedirBeta("/api/config", { headers: { accept: "application/json" } });
      const { googleClientId } = await c.json().catch(() => ({})) as { googleClientId?: string };
      if (!googleClientId) { setMensaje("No se pudo contactar a la beta. Revisa tu conexión e intenta de nuevo."); return; }
      let credencial: string | null;
      try { credencial = await credencialGoogle(googleClientId); } catch (e) { setMensaje(mensajeGoogle(e)); return; }
      if (!credencial) return; // cerró la ventana de Google
      await mandar(credencial);
    } catch {
      setMensaje("No hubo respuesta de la beta. Revisa tu conexión e intenta de nuevo.");
    } finally { setOcupado(false); }
  };

  const aceptar = async () => {
    if (estado.paso !== "terminos") return;
    if (!acepto) { setMensaje("Marca que estás de acuerdo para poder entrar."); return; }
    setMensaje(""); setOcupado(true);
    try { await mandar(estado.credencial, estado.version); }
    catch { setMensaje("No hubo respuesta de la beta. Revisa tu conexión e intenta de nuevo."); }
    finally { setOcupado(false); }
  };

  const Casilla = acepto ? SquareCheck : Square;
  return (
    <ScrollView contentContainerStyle={styles.fondo} testID="entrar-app">
      <View style={styles.tarjeta}>
        <Text style={styles.titulo}>Systecad</Text>
        {estado.paso === "inicio" ? <>
          <Text style={styles.texto}>Entra con la cuenta de Google que dio de alta el administrador.</Text>
          <TouchableOpacity onPress={() => void entrar()} disabled={ocupado} style={[styles.boton, ocupado && styles.apagado]} accessibilityRole="button" testID="entrar-google">
            {ocupado ? <ActivityIndicator color={colors.white} /> : <Text style={styles.textoBoton}>Entrar con Google</Text>}
          </TouchableOpacity>
        </> : <>
          <Text style={styles.texto}>Antes de entrar, lee y acepta los documentos de la beta.</Text>
          <View style={styles.enlaces}>
            <Text style={styles.enlace} onPress={() => void Linking.openURL(urlBeta("/terminos"))} accessibilityRole="link">Términos de uso</Text>
            <Text style={styles.enlace} onPress={() => void Linking.openURL(urlBeta("/privacidad"))} accessibilityRole="link">Aviso de privacidad</Text>
          </View>
          <TouchableOpacity onPress={() => { setAcepto(a => !a); setMensaje(""); }} style={styles.casilla} accessibilityRole="checkbox" accessibilityState={{ checked: acepto }} testID="entrar-acepto">
            <Casilla size={22} color={acepto ? colors.primaryDark : colors.textMuted} />
            <Text style={styles.textoCasilla}>Estoy de acuerdo con los Términos de uso y el Aviso de privacidad.</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => void aceptar()} disabled={ocupado || !acepto} style={[styles.boton, (ocupado || !acepto) && styles.apagado]} accessibilityRole="button" testID="entrar-aceptar">
            {ocupado ? <ActivityIndicator color={colors.white} /> : <Text style={styles.textoBoton}>Aceptar y entrar</Text>}
          </TouchableOpacity>
          <Text style={styles.enlace} onPress={() => { setEstado({ paso: "inicio" }); setMensaje(""); }}>Usar otra cuenta</Text>
        </>}
        {mensaje ? <Text style={styles.error} accessibilityLiveRegion="polite">{mensaje}</Text> : null}
      </View>
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  fondo: { flexGrow: 1, justifyContent: "center", alignItems: "center", padding: 24, backgroundColor: colors.bg },
  tarjeta: { width: "100%", maxWidth: 380, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 12, padding: 24, gap: 16 },
  titulo: { fontSize: 24, fontWeight: "700", color: colors.text },
  texto: { fontSize: 16, color: colors.text, lineHeight: 22 },
  boton: { backgroundColor: colors.primary, borderRadius: 8, minHeight: 48, alignItems: "center", justifyContent: "center", paddingHorizontal: 16 },
  apagado: { opacity: 0.5 },
  textoBoton: { color: colors.white, fontSize: 16, fontWeight: "600" },
  enlaces: { flexDirection: "row", gap: 16, flexWrap: "wrap" },
  enlace: { color: colors.primaryDark, fontSize: 15, textDecorationLine: "underline", paddingVertical: 4 },
  casilla: { flexDirection: "row", gap: 10, alignItems: "flex-start", minHeight: 44 },
  textoCasilla: { flex: 1, fontSize: 15, color: colors.text, lineHeight: 21 },
  error: { color: colors.danger, fontSize: 15, lineHeight: 21 },
});
