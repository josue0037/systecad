// Las dos versiones de un nodo dibujadas con los mismos modelos 2D del lienzo
// (equipos, bornes y cables reales), cada una en su propio almacén para no
// tocar lo que el técnico tiene abierto. Lo que se agrega va en verde, lo que
// se quita en rojo y lo que cambia en ámbar.
import React, { useMemo, useState } from "react";
import { StyleSheet, Text, TouchableOpacity, useWindowDimensions, View } from "react-native";
import type { ComparacionNodo } from "@compuzells/core";
import CanvasScreen from "../topology-app/screens/CanvasScreen";
import { ProveedorDatos, useDataStore, type DatosLienzo } from "../topology-app/store/dataStore";
import { leerSesion } from "./sesion";
import type { Lado } from "./DiagramaComparado";

/** Los datos guardados de una versión, listos para un ProveedorDatos (null si no se pueden leer). */
export function datosDeVersion(texto: string): DatosLienzo | null {
  const leido = leerSesion(texto);
  if (!leido) return null;
  const d = leido.datos;
  return {
    diagram: d.diagram ?? { ...useDataStore.getState().diagram, name: "Versión" },
    buildings: d.buildings ?? {}, containers: d.containers ?? {}, devices: d.devices ?? {}, connections: d.connections ?? {},
  };
}

function Panel({ lado, etiqueta, datos, marcas, alto, foco }: { lado: Lado; etiqueta: string; datos: DatosLienzo; marcas: ComparacionNodo["marcas"]; alto: number; foco: string | null }) {
  return <View style={styles.panel} testID={`lienzo-${lado}`}>
    <View style={[styles.cabeza, { backgroundColor: lado === "antes" ? "#FEF2F2" : "#F0FDF4" }]}>
      <Text style={[styles.titulo, { color: lado === "antes" ? "#991B1B" : "#166534" }]} numberOfLines={1}>{lado === "antes" ? "−" : "+"} {etiqueta}</Text>
    </View>
    <View style={{ height: alto }}>
      <ProveedorDatos datos={datos}>
        <CanvasScreen soloLectura marcas={marcas} focoInicial={foco} />
      </ProveedorDatos>
    </View>
  </View>;
}

export function LienzosComparados({ antes, despues, etiquetaAntes, etiquetaDespues, marcas }: {
  antes: string; despues: string; etiquetaAntes: string; etiquetaDespues: string; marcas: ComparacionNodo["marcas"];
}) {
  const { width, height } = useWindowDimensions();
  // lado a lado solo si cada lado tiene espacio; si no, un selector y una sola versión a la vez
  const juntos = width >= 900;
  const [lado, setLado] = useState<Lado>("despues");
  const datosAntes = useMemo(() => datosDeVersion(antes), [antes]);
  const datosDespues = useMemo(() => datosDeVersion(despues), [despues]);
  // equipos que cambiaron (o en los que cambió un cable), en el orden del diagrama: "Siguiente cambio" los recorre
  const cambiados = useMemo(() => {
    const ids: string[] = [];
    const poner = (id?: string) => { if (id && !ids.includes(id) && (datosAntes?.devices[id] || datosDespues?.devices[id])) ids.push(id); };
    Object.keys(marcas.equipo).forEach(poner);
    for (const id of Object.keys(marcas.cable)) {
      const c = datosDespues?.connections[id] ?? datosAntes?.connections[id];
      poner(c?.sourceDeviceId);
    }
    return ids;
  }, [marcas, datosAntes, datosDespues]);
  const [indice, setIndice] = useState(0);
  if (!datosAntes || !datosDespues) return null;
  // cada lado se centra en el cambio actual; si ahí no existe (se agregó o se quitó), en el siguiente que sí tenga
  const focoEn = (datos: DatosLienzo) => {
    for (let k = 0; k < cambiados.length; k++) {
      const id = cambiados[(indice + k) % cambiados.length];
      if (datos.devices[id]) return id;
    }
    return null;
  };
  const focoAntes = focoEn(datosAntes), focoDespues = focoEn(datosDespues);
  const alto = Math.max(320, Math.round(height * (juntos ? 0.55 : 0.6)));
  const siguiente = cambiados.length > 1 ? <TouchableOpacity onPress={() => setIndice(i => (i + 1) % cambiados.length)} accessibilityRole="button"
    testID="comparar-siguiente" style={styles.siguiente}>
    <Text style={styles.siguienteTexto}>Siguiente cambio ({(indice % cambiados.length) + 1} de {cambiados.length})</Text>
  </TouchableOpacity> : null;
  if (juntos) return <View style={{ gap: 8 }}>
    {siguiente}
    <View style={{ flexDirection: "row", gap: 10 }}>
      <Panel lado="antes" etiqueta={etiquetaAntes} datos={datosAntes} marcas={marcas} alto={alto} foco={focoAntes} />
      <Panel lado="despues" etiqueta={etiquetaDespues} datos={datosDespues} marcas={marcas} alto={alto} foco={focoDespues} />
    </View>
  </View>;
  const opcion = (l: Lado, texto: string) => <TouchableOpacity key={l} onPress={() => setLado(l)} accessibilityRole="tab" accessibilityState={{ selected: lado === l }}
    testID={`comparar-${l}`} style={[styles.opcion, lado === l && (l === "antes" ? styles.opcionAntes : styles.opcionDespues)]}>
    <Text style={[styles.opcionTexto, lado === l && { color: l === "antes" ? "#991B1B" : "#166534" }]} numberOfLines={1}>{texto}</Text>
  </TouchableOpacity>;
  return <View style={{ gap: 8 }}>
    <View style={styles.selector} accessibilityRole="tablist">
      {opcion("antes", etiquetaAntes)}
      {opcion("despues", etiquetaDespues)}
    </View>
    {siguiente}
    {/* key: cada versión monta su propio lienzo con sus datos */}
    {lado === "antes"
      ? <Panel key="antes" lado="antes" etiqueta={etiquetaAntes} datos={datosAntes} marcas={marcas} alto={alto} foco={focoAntes} />
      : <Panel key="despues" lado="despues" etiqueta={etiquetaDespues} datos={datosDespues} marcas={marcas} alto={alto} foco={focoDespues} />}
  </View>;
}

const styles = StyleSheet.create({
  panel: { flex: 1, minWidth: 0, backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", overflow: "hidden" },
  cabeza: { paddingHorizontal: 10, paddingVertical: 8, borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  titulo: { fontWeight: "800" },
  selector: { flexDirection: "row", padding: 3, gap: 3, borderRadius: 10, backgroundColor: "#F3F4F6" },
  opcion: { flex: 1, minHeight: 40, paddingHorizontal: 8, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  opcionAntes: { backgroundColor: "#FEF2F2", borderWidth: 1, borderColor: "#FCA5A5" },
  opcionDespues: { backgroundColor: "#F0FDF4", borderWidth: 1, borderColor: "#86EFAC" },
  siguiente: { alignSelf: "flex-start", minHeight: 40, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: "#BFDBFE", backgroundColor: "#EFF6FF", justifyContent: "center" },
  siguienteTexto: { color: "#1D4ED8", fontWeight: "700" },
  opcionTexto: { fontWeight: "700", color: "#4B5563", fontSize: 13 },
});
