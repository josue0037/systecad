import React, { useCallback, useEffect, useRef, useState } from "react";
import { Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { BookOpen, CircleHelp, Eraser, FolderOpen, Lightbulb, LogOut, MessageSquare, Ruler, Share2, Undo2 } from "lucide-react-native";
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
import { MAXIMO_ARCHIVO, abrirEjemplo, cerrarEjemplo, escribirSesion, exportarLienzo, importarLienzo, iniciarSesion, limpiarSesion, viendoEjemplo } from "./sesion";
import ArchivoLienzo from "./ArchivoLienzo";
import TutorialBeta from "./TutorialBeta";
import AvisoResponsabilidad from "./AvisoResponsabilidad";
import EscalaReal from "./EscalaReal";

type Pestana = "lienzo" | "escala" | "catalogo" | "feedback";
const PESTANAS: { id: Pestana; texto: string; Icono: typeof Share2 }[] = [
  { id: "lienzo", texto: "Lienzo", Icono: Share2 },
  { id: "escala", texto: "Escala real", Icono: Ruler },
  { id: "catalogo", texto: "Catálogo", Icono: BookOpen },
  { id: "feedback", texto: "Feedback", Icono: MessageSquare },
];

/** Beta web: lienzo, catálogo y feedback, con la topología guardada en la pestaña. */
export default function BetaApp() {
  const [listo, setListo] = useState(false);
  // en el teléfono los botones van solo con ícono y más juntos para que quepan en una fila
  const angosta = useWindowDimensions().width < 480;
  const [pestana, setPestana] = useState<Pestana>("lienzo");
  const [aviso, setAviso] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<AvisoAgrupado[]>([]);
  const [guiaPoe, setGuiaPoe] = useState<string | null>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [fichaComentada, setFichaComentada] = useState<string | null>(null);
  const [ejemplo, setEjemplo] = useState(false);
  const [avisoResponsabilidad, setAvisoResponsabilidad] = useState(false);
  const [archivo, setArchivo] = useState(false);
  // un solo tutorial: el de la beta (el botón ? del lienzo también lo abre)
  const [tutorial, setTutorial] = useState(() => !useUiStore.getState().tutorialBetaVisto);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  const actualizarUsuario = useCallback(() => { pedirUsuario().then(setUsuario); }, []);

  useEffect(() => {
    const { restaurada, almacenamiento } = iniciarSesion();
    useHistorial.getState().reiniciar();
    setEjemplo(viendoEjemplo());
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
    // Al poner el primer elemento de un diagrama vacío se pide "Enterado" (también tras Limpiar).
    // Abrir o cerrar el ejemplo no cuenta: el ejemplo ya se marcó antes de cargarse.
    const elementos = (s: ReturnType<typeof useDataStore.getState>) =>
      Object.keys(s.buildings).length + Object.keys(s.containers).length + Object.keys(s.devices).length;
    const quitarDatos = useDataStore.subscribe((sig, prev) => {
      guardar();
      setAvisos(calcularAvisos());
      if (elementos(prev) === 0 && elementos(sig) > 0 && !viendoEjemplo()) setAvisoResponsabilidad(true);
    });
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

  const exportar = () => {
    setArchivo(false);
    const { nombre, texto } = exportarLienzo();
    try {
      const url = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
      const enlace = document.createElement("a");
      enlace.href = url;
      enlace.download = nombre;
      enlace.click();
      setTimeout(() => URL.revokeObjectURL(url), 1000);
      setAviso(`Se descargó ${nombre}.`);
    } catch {
      setAviso("Este navegador no permitió descargar el archivo.");
    }
  };

  const importar = () => {
    setArchivo(false);
    const entrada = document.createElement("input");
    entrada.type = "file";
    entrada.accept = ".json,application/json";
    entrada.onchange = async () => {
      const elegido = entrada.files?.[0];
      if (!elegido) return;
      if (elegido.size > MAXIMO_ARCHIVO) { setAviso("Ese archivo es demasiado grande para ser un lienzo exportado."); return; }
      const d = useDataStore.getState();
      const hayAlgo = Object.keys(d.buildings).length + Object.keys(d.containers).length + Object.keys(d.devices).length > 0;
      if (hayAlgo && !confirmar("¿Reemplazar la topología actual con la del archivo? Si no la exportaste, se pierde.")) return;
      if (!importarLienzo(await elegido.text())) { setAviso("Ese archivo no es un lienzo exportado de Systecad."); return; }
      useHistorial.getState().reiniciar();
      setAviso("Se importó el lienzo.");
    };
    entrada.click();
  };

  const verEjemplo = () => {
    if (!abrirEjemplo()) { setAviso("Este navegador no permite guardar en la pestaña: no se puede abrir el ejemplo sin perder tu topología."); return; }
    useHistorial.getState().reiniciar();
    setEjemplo(true);
    setAviso(null);
    setPestana("lienzo");
  };

  const salirEjemplo = () => {
    cerrarEjemplo();
    useHistorial.getState().reiniciar();
    setEjemplo(false);
  };

  if (!listo) return null;

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: "#F8FAFC" }}>
      <View style={{ backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: angosta ? 4 : 8, paddingHorizontal: angosta ? 8 : 12, paddingTop: 8 }}>
          <Text style={{ fontWeight: "800", color: "#111827", fontSize: 16 }}>Systecad</Text>
          <Text style={{ fontSize: 11, fontWeight: "700", color: "#1D4ED8", backgroundColor: "#DBEAFE", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 }}>Beta</Text>
          <Text style={{ flex: 1, fontSize: 11, color: "#6B7280" }} numberOfLines={1}>v{VERSION}{usuario ? ` · ${usuario.nombre}` : ""}{usuario?.validador ? " · validador" : ""}</Text>
          {pestana === "lienzo" && !ejemplo ? <TouchableOpacity onPress={verEjemplo} accessibilityRole="button" accessibilityLabel="Ver lienzo de ejemplo" testID="beta-ejemplo"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: angosta ? 0 : 12, borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <Lightbulb size={16} color="#B45309" />
            {angosta ? null : <Text style={{ color: "#B45309", fontWeight: "700" }}>Ver ejemplo</Text>}
          </TouchableOpacity> : null}
          {pestana === "lienzo" && !ejemplo ? <TouchableOpacity onPress={() => setArchivo(true)} accessibilityRole="button" accessibilityLabel="Exportar o importar el lienzo" testID="beta-archivo"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: angosta ? 0 : 12, borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <FolderOpen size={16} color="#1D4ED8" />
            {angosta ? null : <Text style={{ color: "#1D4ED8", fontWeight: "700" }}>Archivo</Text>}
          </TouchableOpacity> : null}
          {pestana === "lienzo" && !ejemplo ? <TouchableOpacity onPress={limpiar} accessibilityRole="button" accessibilityLabel="Limpiar topología" testID="beta-limpiar"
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
        {ejemplo ? <View testID="beta-ejemplo-aviso" style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 6, backgroundColor: "#FEF3C7" }}>
          <Lightbulb size={16} color="#92400E" />
          <Text style={{ flex: 1, color: "#78350F", fontSize: 13 }}>{angosta ? "Ejemplo solo para ver: toca bornes y cables." : "Ejemplo solo para ver: desplázate, haz zoom y toca bornes y cables para ver sus datos."}</Text>
          <TouchableOpacity onPress={salirEjemplo} accessibilityRole="button" accessibilityLabel="Salir del ejemplo y volver a mi topología" testID="beta-ejemplo-salir"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 8, backgroundColor: "#fff", borderWidth: 1, borderColor: "#FCD34D" }}>
            <Undo2 size={16} color="#92400E" />
            <Text style={{ color: "#92400E", fontWeight: "700" }}>{angosta ? "Salir" : "Volver a mi topología"}</Text>
          </TouchableOpacity>
        </View> : null}
        {aviso ? <TouchableOpacity onPress={() => setAviso(null)} style={{ padding: 8, backgroundColor: "#EFF6FF" }}>
          <Text style={{ color: "#1E3A8A" }}>{aviso}  Cerrar</Text>
        </TouchableOpacity> : null}
        <AvisosDiagrama avisos={avisos} onVerCompatibles={() => setGuiaPoe(textoGuiaPoe(Object.values(catalogoBeta.fichas)))} />
        {guiaPoe ? <TouchableOpacity onPress={() => setGuiaPoe(null)} style={{ padding: 8, backgroundColor: "#EFF6FF" }}>
          <Text style={{ color: "#1E3A8A" }}>{guiaPoe}  Cerrar</Text>
        </TouchableOpacity> : null}
        <View style={{ flex: 1 }}>
          <CanvasScreen onVerCompatibles={() => setGuiaPoe(textoGuiaPoe(Object.values(catalogoBeta.fichas)))} onAyuda={() => setTutorial(true)} soloLectura={ejemplo} />
        </View>
      </View>
      {pestana === "escala" ? <View style={{ flex: 1, minHeight: 0 }}><EscalaReal /></View> : null}
      <View style={{ flex: 1, minHeight: 0, display: pestana === "catalogo" ? "flex" : "none" }}>
        <CatalogoBeta usuario={usuario} onDecision={actualizarUsuario}
          onComentar={slug => { setFichaComentada(slug); setPestana("feedback"); }} />
      </View>
      <View style={{ flex: 1, minHeight: 0, display: pestana === "feedback" ? "flex" : "none" }}>
        <FeedbackBeta usuario={usuario} ficha={fichaComentada} onQuitarFicha={() => setFichaComentada(null)} />
      </View>
      <ArchivoLienzo visible={archivo} onExportar={exportar} onImportar={importar} onCerrar={() => setArchivo(false)} />
      <AvisoResponsabilidad visible={avisoResponsabilidad} onEnterado={() => setAvisoResponsabilidad(false)} />
      <TutorialBeta visible={tutorial} onCerrar={noMostrar => { if (noMostrar) useUiStore.getState().ocultarTutorialBeta(); setTutorial(false); }} />
    </View>
  );
}
