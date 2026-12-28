import React, { useEffect, useState } from "react";
import { Linking, Modal, Platform, StyleSheet, Text, TouchableOpacity, View } from "react-native";
import { BookOpen, FolderOpen, MessageSquare, Share2, ShieldCheck, Sparkles, Square, SquareCheck } from "lucide-react-native";

interface Paso { Icono: typeof Share2; titulo: string; texto: string }

const PASOS: Paso[] = [
  { Icono: Sparkles, titulo: "Bienvenido a la beta de Systecad",
    texto: "Aquí pruebas el lienzo y el catálogo y nos cuentas qué falla. Tu topología se guarda solo en esta pestaña del navegador: si la cierras o tocas Limpiar, se borra. Para conservarla, expórtala con Archivo." },
  { Icono: Share2, titulo: "Arma tu topología",
    texto: "En Lienzo, da doble tap o deja presionado el espacio en blanco para agregar un edificio, un contenedor o un dispositivo. Da doble tap sobre un objeto para editarlo. Para moverlo, déjalo presionado un momento hasta que se levante y arrástralo; suéltalo encima de otro para meterlo dentro. Para recorrer el lienzo, desliza el dedo sin esperar, aunque empieces sobre un objeto." },
  { Icono: Share2, titulo: "Conecta los equipos",
    texto: "Toca un borne del equipo de origen y luego uno del destino para crear el cable. Toca un cable para verlo al frente con sus dos equipos. Los avisos de arriba te dicen si falta alimentación o algo no es compatible. Con Ver ejemplo (el foco de arriba) abres una instalación completa para explorarla." },
  { Icono: FolderOpen, titulo: "Guarda una copia",
    texto: "Con Archivo (la carpeta de arriba) exportas tu topología como archivo para respaldarla o abrirla en otro teléfono o computadora. Con Importar abres un archivo que hayas exportado; reemplaza lo que hay en el lienzo. Las fotos no se incluyen." },
  { Icono: BookOpen, titulo: "Consulta el catálogo",
    texto: "En Catálogo están las fichas de los equipos. Las que dicen \"en revisión\" pueden tener errores: confirma con el fabricante antes de instalar. Si eres validador, ahí mismo puedes validarlas o rechazarlas." },
  { Icono: MessageSquare, titulo: "Cuéntanos qué encontraste",
    texto: "En Feedback describe el problema o la idea. Se envía con tu nombre registrado y, si quieres, con tu topología para reproducir el caso." },
  { Icono: ShieldCheck, titulo: "Tu información",
    texto: "Systecad es un sistema experimental, sin relación con los fabricantes de los equipos: la información sale de fichas y manuales públicos y quien la usa se hace responsable de su uso. Puedes volver a ver este tutorial con el botón ? de arriba." },
];

/** Abre una página propia de la beta (términos, privacidad) en otra pestaña. */
export function abrir(ruta: string) {
  if (Platform.OS === "web") window.open(ruta, "_blank", "noopener");
  else Linking.openURL(ruta);
}

interface Props {
  visible: boolean;
  /** `noMostrar`: la persona marcó "No volver a mostrar". */
  onCerrar: (noMostrar: boolean) => void;
}

/** Tutorial de inicio de la beta, en pasos, con la opción de no volver a mostrarlo. */
export default function TutorialBeta({ visible, onCerrar }: Props) {
  const [paso, setPaso] = useState(0);
  const [noMostrar, setNoMostrar] = useState(false);
  useEffect(() => { if (visible) setPaso(0); }, [visible]);

  const { Icono, titulo, texto } = PASOS[paso];
  const ultimo = paso === PASOS.length - 1;
  const cerrar = () => onCerrar(noMostrar);
  const Casilla = noMostrar ? SquareCheck : Square;

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={cerrar}>
    <View style={styles.fondo}>
      <View style={styles.tarjeta} testID="tutorial-beta">
        <View style={styles.puntos}>
          {PASOS.map((_, i) => <View key={i} style={[styles.punto, i === paso && styles.puntoActivo]} />)}
        </View>
        <Icono size={40} color="#1D4ED8" />
        <Text style={styles.titulo}>{titulo}</Text>
        <Text style={styles.texto}>{texto}</Text>
        {ultimo ? <View style={styles.enlaces}>
          <Text style={styles.enlace} onPress={() => abrir("/terminos")} accessibilityRole="link">Términos de uso</Text>
          <Text style={styles.enlace} onPress={() => abrir("/privacidad")} accessibilityRole="link">Aviso de privacidad</Text>
        </View> : null}

        <TouchableOpacity onPress={() => setNoMostrar(v => !v)} accessibilityRole="checkbox" accessibilityState={{ checked: noMostrar }}
          testID="tutorial-no-mostrar" style={styles.casilla}>
          <Casilla size={20} color={noMostrar ? "#1D4ED8" : "#6B7280"} />
          <Text style={styles.casillaTexto}>No volver a mostrar</Text>
        </TouchableOpacity>

        <View style={styles.acciones}>
          {paso > 0
            ? <TouchableOpacity onPress={() => setPaso(p => p - 1)} style={styles.secundario} accessibilityRole="button"><Text style={styles.secundarioTexto}>Anterior</Text></TouchableOpacity>
            : <TouchableOpacity onPress={cerrar} style={styles.secundario} accessibilityRole="button" testID="tutorial-saltar"><Text style={styles.secundarioTexto}>Saltar</Text></TouchableOpacity>}
          <TouchableOpacity onPress={() => (ultimo ? cerrar() : setPaso(p => p + 1))} style={[styles.principal, ultimo && styles.terminar]}
            accessibilityRole="button" testID="tutorial-siguiente">
            <Text style={styles.principalTexto}>{ultimo ? "Empezar" : "Siguiente"}</Text>
          </TouchableOpacity>
        </View>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(15,23,42,0.6)", justifyContent: "center", alignItems: "center", padding: 16 },
  tarjeta: { width: "100%", maxWidth: 420, backgroundColor: "#fff", borderRadius: 16, padding: 20, alignItems: "center", gap: 10 },
  puntos: { flexDirection: "row", gap: 6, marginBottom: 6 },
  punto: { width: 8, height: 8, borderRadius: 4, backgroundColor: "#E5E7EB" },
  puntoActivo: { width: 20, backgroundColor: "#1D4ED8" },
  titulo: { fontSize: 19, fontWeight: "800", color: "#111827", textAlign: "center" },
  texto: { fontSize: 15, color: "#4B5563", textAlign: "center", lineHeight: 22 },
  enlaces: { flexDirection: "row", gap: 16, flexWrap: "wrap", justifyContent: "center" },
  enlace: { color: "#1D4ED8", fontWeight: "700", textDecorationLine: "underline", paddingVertical: 6 },
  casilla: { flexDirection: "row", alignItems: "center", gap: 8, minHeight: 44, alignSelf: "flex-start", marginTop: 4 },
  casillaTexto: { color: "#374151", fontSize: 15 },
  acciones: { flexDirection: "row", alignSelf: "stretch", justifyContent: "space-between", gap: 12 },
  secundario: { minHeight: 44, paddingHorizontal: 16, justifyContent: "center", borderRadius: 999, borderWidth: 1, borderColor: "#E5E7EB" },
  secundarioTexto: { color: "#374151", fontWeight: "700", fontSize: 15 },
  principal: { minHeight: 44, paddingHorizontal: 22, justifyContent: "center", borderRadius: 999, backgroundColor: "#1D4ED8" },
  terminar: { backgroundColor: "#16A34A" },
  principalTexto: { color: "#fff", fontWeight: "800", fontSize: 15 },
});
