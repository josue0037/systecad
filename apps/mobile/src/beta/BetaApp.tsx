import React, { useCallback, useEffect, useRef, useState } from "react";
import { Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { BookOpen, CircleHelp, Eraser, LogOut, MessageSquare, Share2 } from "lucide-react-native";
import AvisosDiagrama, { type AvisoAgrupado } from "../topology-app/components/AvisosDiagrama";
import CanvasScreen from "../topology-app/screens/CanvasScreen";
import { useCatalogStore } from "../topology-app/store/catalogStore";
import { useDataStore } from "../topology-app/store/dataStore";
import { useHistorial } from "../topology-app/store/historial";
import { useUiStore } from "../topology-app/store/uiStore";
import { calcularAvisos, textoGuiaPoe } from "../topology-app/utils/avisos";
import { confirmar } from "../lib/confirm";
import { VERSION, pedirUsuario, salir, type Usuario } from "./api";
import { catalogoBeta } from "./catalogo";
import CatalogoBeta from "./CatalogoBeta";
import FeedbackBeta from "./FeedbackBeta";
import { escribirSesion, iniciarSesion, limpiarSesion } from "./sesion";
import TutorialBeta from "./TutorialBeta";

type Pestana = "lienzo" | "catalogo" | "feedback";
const PESTANAS: { id: Pestana; texto: string; Icono: typeof Share2 }[] = [
  { id: "lienzo", texto: "Lienzo", Icono: Share2 },
  { id: "catalogo", texto: "Catálogo", Icono: BookOpen },
  { id: "feedback", texto: "Feedback", Icono: MessageSquare },
];

/** Beta web: lienzo, catálogo y feedback, con la topología guardada en la pestaña. */
export default function BetaApp() {
  const [listo, setListo] = useState(false);
  // en el teléfono, Limpiar va solo con ícono para que quepan la versión y el nombre
  const angosta = useWindowDimensions().width < 480;
  const [pestana, setPestana] = useState<Pestana>("lienzo");
  const [aviso, setAviso] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<AvisoAgrupado[]>([]);
  const [guiaPoe, setGuiaPoe] = useState<string | null>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [fichaComentada, setFichaComentada] = useState<string | null>(null);
  // el tutorial de la beta reemplaza a la guía del lienzo al entrar (la del lienzo sigue en su botón ?)
  const [tutorial, setTutorial] = useState(() => {
    const ui = useUiStore.getState();
    if (!ui.guideSeen) ui.dismissGuide();
    return !ui.tutorialBetaVisto;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const actualizarUsuario = useCallback(() => { pedirUsuario().then(setUsuario); }, []);

  useEffect(() => {
    const { restaurada, almacenamiento } = iniciarSesion();
    useHistorial.getState().reiniciar();
    if (!almacenamiento) setAviso("Este navegador no permite guardar en la pestaña: si recargas, la topología se pierde.");
    else if (restaurada) {
      // reescribe ya depurado lo que se recuperó, sin las piezas que no pasaron la revisión
      escribirSesion();
      setAviso("Se recuperó la topología de esta pestaña.");
    }
    setAvisos(calcularAvisos());
    setListo(true);
    actualizarUsuario();

    const guardar = () => {
      if (timer.current) clearTimeout(timer.current);
      timer.current = setTimeout(() => {
        if (!escribirSesion()) setAviso("No se pudo guardar en la pestaña: si recargas, la topología se pierde.");
      }, 300);
    };
    const quitarDatos = useDataStore.subscribe(() => { guardar(); setAvisos(calcularAvisos()); });
    const quitarCatalogo = useCatalogStore.subscribe((sig, prev) => {
      if (sig.cableTypes !== prev.cableTypes || sig.protocols !== prev.protocols || sig.portTypes !== prev.portTypes ||
          sig.configFieldKeys !== prev.configFieldKeys || sig.containerTypes !== prev.containerTypes) guardar();
    });
    return () => {
      quitarDatos();
      quitarCatalogo();
      if (timer.current) clearTimeout(timer.current);
    };
  }, [actualizarUsuario]);

  const limpiar = () => {
    if (!confirmar("¿Borrar toda la topología de esta pestaña? No se puede deshacer.")) return;
    limpiarSesion();
    useHistorial.getState().reiniciar();
    setAviso(null);
  };

  if (!listo) return null;

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: "#F8FAFC" }}>
      <View style={{ backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingTop: 8 }}>
          <Text style={{ fontWeight: "800", color: "#111827", fontSize: 16 }}>Systecad</Text>
          <Text style={{ fontSize: 11, fontWeight: "700", color: "#1D4ED8", backgroundColor: "#DBEAFE", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 }}>Beta</Text>
          <Text style={{ flex: 1, fontSize: 11, color: "#6B7280" }} numberOfLines={1}>v{VERSION}{usuario ? ` · ${usuario.nombre}` : ""}{usuario?.validador ? " · validador" : ""}</Text>
          {pestana === "lienzo" ? <TouchableOpacity onPress={limpiar} accessibilityRole="button" accessibilityLabel="Limpiar topología" testID="beta-limpiar"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <Eraser size={16} color="#B91C1C" />
            {angosta ? null : <Text style={{ color: "#B91C1C", fontWeight: "700" }}>Limpiar</Text>}
          </TouchableOpacity> : null}
          <TouchableOpacity onPress={() => setTutorial(true)} accessibilityRole="button" accessibilityLabel="Ver el tutorial" testID="beta-tutorial"
            style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <CircleHelp size={16} color="#374151" />
          </TouchableOpacity>
          <TouchableOpacity onPress={() => { if (confirmar("¿Cerrar sesión? Tu topología se queda en esta pestaña.")) salir(); }}
            accessibilityRole="button" accessibilityLabel="Cerrar sesión" testID="beta-salir"
            style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <LogOut size={16} color="#374151" />
          </TouchableOpacity>
        </View>
        <View style={{ flexDirection: "row" }} accessibilityRole="tablist">
          {PESTANAS.map(({ id, texto, Icono }) => {
            const activa = pestana === id;
            return <TouchableOpacity key={id} onPress={() => setPestana(id)} accessibilityRole="tab" accessibilityState={{ selected: activa }} testID={`pestana-${id}`}
              style={{ flex: 1, minHeight: 44, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, borderBottomWidth: 3, borderBottomColor: activa ? "#1D4ED8" : "transparent" }}>
              <Icono size={16} color={activa ? "#1D4ED8" : "#6B7280"} />
              <Text style={{ fontWeight: "700", color: activa ? "#1D4ED8" : "#6B7280" }}>{texto}</Text>
            </TouchableOpacity>;
          })}
        </View>
      </View>

      <View style={{ flex: 1, minHeight: 0, display: pestana === "lienzo" ? "flex" : "none" }}>
        {aviso ? <TouchableOpacity onPress={() => setAviso(null)} style={{ padding: 8, backgroundColor: "#EFF6FF" }}>
          <Text style={{ color: "#1E3A8A" }}>{aviso}  Cerrar</Text>
        </TouchableOpacity> : null}
        <AvisosDiagrama avisos={avisos} onVerCompatibles={() => setGuiaPoe(textoGuiaPoe(Object.values(catalogoBeta.fichas)))} />
        {guiaPoe ? <TouchableOpacity onPress={() => setGuiaPoe(null)} style={{ padding: 8, backgroundColor: "#EFF6FF" }}>
          <Text style={{ color: "#1E3A8A" }}>{guiaPoe}  Cerrar</Text>
        </TouchableOpacity> : null}
        <View style={{ flex: 1 }}>
          <CanvasScreen onVerCompatibles={() => setGuiaPoe(textoGuiaPoe(Object.values(catalogoBeta.fichas)))} />
        </View>
      </View>
      <View style={{ flex: 1, minHeight: 0, display: pestana === "catalogo" ? "flex" : "none" }}>
        <CatalogoBeta usuario={usuario} onDecision={actualizarUsuario}
          onComentar={slug => { setFichaComentada(slug); setPestana("feedback"); }} />
      </View>
      <View style={{ flex: 1, minHeight: 0, display: pestana === "feedback" ? "flex" : "none" }}>
        <FeedbackBeta usuario={usuario} ficha={fichaComentada} onQuitarFicha={() => setFichaComentada(null)} />
      </View>
      <TutorialBeta visible={tutorial} onCerrar={noMostrar => { if (noMostrar) useUiStore.getState().ocultarTutorialBeta(); setTutorial(false); }} />
    </View>
  );
}
