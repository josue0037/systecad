import React, { useEffect, useRef, useState } from "react";
import { Text, TouchableOpacity, View } from "react-native";
import { Eraser } from "lucide-react-native";
import AvisosDiagrama, { type AvisoAgrupado } from "../topology-app/components/AvisosDiagrama";
import CanvasScreen from "../topology-app/screens/CanvasScreen";
import { useCatalogStore } from "../topology-app/store/catalogStore";
import { useDataStore } from "../topology-app/store/dataStore";
import { useHistorial } from "../topology-app/store/historial";
import { calcularAvisos, textoGuiaPoe } from "../topology-app/utils/avisos";
import { confirmar } from "../lib/confirm";
import { catalogoBeta } from "./catalogo";
import { escribirSesion, iniciarSesion, limpiarSesion } from "./sesion";

const VERSION = process.env.EXPO_PUBLIC_VERSION ?? "local";

/** Beta web: solo el lienzo, con el catálogo empaquetado y la topología guardada en la pestaña. */
export default function BetaApp() {
  const [listo, setListo] = useState(false);
  const [aviso, setAviso] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<AvisoAgrupado[]>([]);
  const [guiaPoe, setGuiaPoe] = useState<string | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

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
  }, []);

  const limpiar = () => {
    if (!confirmar("¿Borrar toda la topología de esta pestaña? No se puede deshacer.")) return;
    limpiarSesion();
    useHistorial.getState().reiniciar();
    setAviso(null);
  };

  if (!listo) return null;

  return (
    <View style={{ flex: 1, minHeight: 0, backgroundColor: "#F8FAFC" }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 12, paddingVertical: 8, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}>
        <Text style={{ fontWeight: "800", color: "#111827", fontSize: 16 }}>Systecad</Text>
        <Text style={{ fontSize: 11, fontWeight: "700", color: "#1D4ED8", backgroundColor: "#DBEAFE", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 }}>Beta</Text>
        <Text style={{ flex: 1, fontSize: 11, color: "#6B7280" }} numberOfLines={1}>v{VERSION}</Text>
        <TouchableOpacity onPress={limpiar} accessibilityRole="button" accessibilityLabel="Limpiar topología" testID="beta-limpiar"
          style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
          <Eraser size={16} color="#B91C1C" />
          <Text style={{ color: "#B91C1C", fontWeight: "700" }}>Limpiar</Text>
        </TouchableOpacity>
      </View>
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
  );
}
