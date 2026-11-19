import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Download, FilePlus2, FolderInput, MapPin, Pencil, Trash2, Undo2 } from "lucide-react-native";
import type { ResumenNodo } from "./nodos";
import { almacenNodos, borrarNodo, crearNodo, renombrarNodo } from "./sesion";

interface Props {
  /** Se vuelve a leer la lista cada vez que cambia (al entrar a la pantalla o tras guardar). */
  version: number;
  /** Nodo abierto en el lienzo, o null si se está en Práctica. */
  abierto: string | null;
  onAbrir: (id: string) => void;
  onPractica: () => void;
  onImportar: () => void;
  onDescargar: (id: string) => void;
  onAviso: (texto: string) => void;
}

const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/**
 * Mis nodos: las topologías de campo, guardadas en este navegador. Práctica
 * (el lienzo de siempre) no se toca al abrir, crear o borrar un nodo.
 */
export default function MisNodos({ version, abierto, onAbrir, onPractica, onImportar, onDescargar, onAviso }: Props) {
  const almacen = almacenNodos();
  const [lista, setLista] = useState<ResumenNodo[] | null>(null);
  const [nombre, setNombre] = useState("");
  const [renombrando, setRenombrando] = useState<{ id: string; texto: string } | null>(null);
  const [borrando, setBorrando] = useState<{ id: string; texto: string } | null>(null);

  const leer = useCallback(() => {
    if (!almacen) { setLista([]); return; }
    almacen.nodos.listar().then(setLista).catch(() => { setLista([]); onAviso("No se pudo leer Mis nodos en este navegador."); });
  }, [almacen, onAviso]);
  useEffect(leer, [leer, version]);

  const crear = async (conPractica: boolean) => {
    const id = await crearNodo(nombre.trim() || "Nodo nuevo", conPractica);
    if (!id) { onAviso("No se pudo crear el nodo en este navegador."); return; }
    setNombre("");
    onAbrir(id);
  };

  const guardarNombre = async () => {
    if (!renombrando) return;
    if (!(await renombrarNodo(renombrando.id, renombrando.texto))) onAviso("No se pudo cambiar el nombre.");
    setRenombrando(null);
    leer();
  };

  const borrar = async (nodo: ResumenNodo) => {
    if (!(await borrarNodo(nodo.id))) { onAviso("No se pudo borrar el nodo."); return; }
    setBorrando(null);
    if (nodo.id === abierto) onPractica();
    onAviso(`Se borró ${nodo.nombre}.`);
    leer();
  };

  if (!almacen) return <View style={styles.pantalla} testID="mis-nodos">
    <Text style={styles.titulo}>Mis nodos</Text>
    <Text style={styles.nota}>Este navegador no permite guardar nodos (puede ser una ventana privada). Usa Práctica y exporta tu trabajo con Archivo.</Text>
  </View>;

  return (
    <ScrollView style={{ flex: 1 }} contentContainerStyle={styles.pantalla} testID="mis-nodos">
      <View style={{ gap: 4 }}>
        <Text style={styles.titulo}>Mis nodos</Text>
        <Text style={styles.nota}>Topologías de nodos reales para documentar en campo. Se guardan solas en este navegador y no se pierden al cerrar la pestaña;
          aun así descarga un respaldo de vez en cuando. Práctica y el ejemplo siguen igual.</Text>
      </View>

      {abierto ? <TouchableOpacity onPress={onPractica} style={styles.practica} accessibilityRole="button" testID="nodos-practica">
        <Undo2 size={16} color="#1D4ED8" />
        <Text style={styles.textoAzul}>Volver a Práctica</Text>
      </TouchableOpacity> : null}

      <View style={styles.crear} testID="nodos-crear">
        <Text style={styles.subtitulo}>Nuevo nodo</Text>
        <TextInput value={nombre} onChangeText={setNombre} placeholder="Nombre del sitio, p. ej. Torre Totolmajac" style={styles.entrada}
          accessibilityLabel="Nombre del nodo nuevo" testID="nodos-nombre" maxLength={80} />
        <View style={styles.fila}>
          <TouchableOpacity onPress={() => crear(false)} style={styles.botonFuerte} accessibilityRole="button" testID="nodos-crear-vacio">
            <FilePlus2 size={16} color="#fff" /><Text style={styles.textoBlanco}>Crear vacío</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => crear(true)} style={styles.boton} accessibilityRole="button" testID="nodos-crear-practica">
            <FilePlus2 size={16} color="#1D4ED8" /><Text style={styles.textoAzul}>Crear con lo que hay en Práctica</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={onImportar} style={styles.boton} accessibilityRole="button" testID="nodos-importar">
            <FolderInput size={16} color="#1D4ED8" /><Text style={styles.textoAzul}>Importar archivo</Text>
          </TouchableOpacity>
        </View>
      </View>

      {lista === null ? <Text style={styles.nota}>Leyendo…</Text>
        : lista.length === 0 ? <Text style={styles.nota} testID="nodos-vacio">Todavía no hay nodos. Crea uno con el nombre del sitio al que vas.</Text>
        : lista.map(n => {
          const esAbierto = n.id === abierto;
          return <View key={n.id} style={[styles.tarjeta, esAbierto && styles.tarjetaAbierta]} testID={`nodo-${n.nombre}`}>
            <View style={styles.fila}>
              <MapPin size={16} color={esAbierto ? "#1D4ED8" : "#475569"} />
              {renombrando?.id === n.id
                ? <TextInput value={renombrando.texto} onChangeText={texto => setRenombrando({ id: n.id, texto })} onSubmitEditing={guardarNombre}
                  style={[styles.entrada, { flex: 1 }]} autoFocus accessibilityLabel="Nuevo nombre" testID="nodo-renombrar-texto" maxLength={80} />
                : <Text style={styles.nombre} numberOfLines={1}>{n.nombre}</Text>}
              {esAbierto ? <Text style={styles.insignia}>Abierto</Text> : null}
            </View>
            <Text style={styles.detalle}>{n.equipos} {n.equipos === 1 ? "equipo" : "equipos"} · {n.conexiones} {n.conexiones === 1 ? "cable" : "cables"} · guardado {fecha(n.actualizado)}</Text>
            {borrando?.id === n.id ? <View style={{ gap: 6 }} testID="nodo-borrar-confirmar">
              <Text style={styles.peligroTexto}>Para borrar este nodo escribe su nombre: {n.nombre}. No se puede deshacer.</Text>
              <TextInput value={borrando.texto} onChangeText={texto => setBorrando({ id: n.id, texto })} style={styles.entrada}
                accessibilityLabel="Escribe el nombre para confirmar" testID="nodo-borrar-texto" />
              <View style={styles.fila}>
                <TouchableOpacity disabled={borrando.texto.trim() !== n.nombre} onPress={() => borrar(n)} accessibilityRole="button" testID="nodo-borrar-si"
                  style={[styles.botonPeligro, borrando.texto.trim() !== n.nombre && { opacity: 0.4 }]}>
                  <Trash2 size={16} color="#fff" /><Text style={styles.textoBlanco}>Borrar</Text>
                </TouchableOpacity>
                <TouchableOpacity onPress={() => setBorrando(null)} style={styles.boton} accessibilityRole="button">
                  <Text style={styles.textoGris}>Cancelar</Text>
                </TouchableOpacity>
              </View>
            </View> : <View style={styles.fila}>
              {esAbierto ? null : <TouchableOpacity onPress={() => onAbrir(n.id)} style={styles.botonFuerte} accessibilityRole="button" testID={`nodo-abrir-${n.nombre}`}>
                <Text style={styles.textoBlanco}>Abrir</Text>
              </TouchableOpacity>}
              {renombrando?.id === n.id
                ? <TouchableOpacity onPress={guardarNombre} style={styles.boton} accessibilityRole="button" testID="nodo-renombrar-guardar">
                  <Text style={styles.textoAzul}>Guardar nombre</Text>
                </TouchableOpacity>
                : <TouchableOpacity onPress={() => setRenombrando({ id: n.id, texto: n.nombre })} style={styles.boton} accessibilityRole="button" accessibilityLabel={`Cambiar nombre de ${n.nombre}`}>
                  <Pencil size={15} color="#1D4ED8" /><Text style={styles.textoAzul}>Nombre</Text>
                </TouchableOpacity>}
              <TouchableOpacity onPress={() => onDescargar(n.id)} style={styles.boton} accessibilityRole="button" accessibilityLabel={`Descargar respaldo de ${n.nombre}`}>
                <Download size={15} color="#1D4ED8" /><Text style={styles.textoAzul}>Respaldo</Text>
              </TouchableOpacity>
              <TouchableOpacity onPress={() => setBorrando({ id: n.id, texto: "" })} style={styles.boton} accessibilityRole="button" accessibilityLabel={`Borrar ${n.nombre}`} testID={`nodo-borrar-${n.nombre}`}>
                <Trash2 size={15} color="#B91C1C" /><Text style={styles.peligroTexto}>Borrar</Text>
              </TouchableOpacity>
            </View>}
          </View>;
        })}
    </ScrollView>
  );
}

const styles = StyleSheet.create({
  pantalla: { padding: 16, gap: 14, maxWidth: 760, width: "100%", alignSelf: "center" },
  titulo: { fontSize: 20, fontWeight: "800", color: "#111827" },
  subtitulo: { fontSize: 14, fontWeight: "800", color: "#1E293B" },
  nota: { fontSize: 13, color: "#475569", lineHeight: 19 },
  crear: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: "#E2E8F0" },
  entrada: { minHeight: 44, borderWidth: 1, borderColor: "#CBD5E1", borderRadius: 8, paddingHorizontal: 10, backgroundColor: "#fff", fontSize: 15 },
  fila: { flexDirection: "row", alignItems: "center", flexWrap: "wrap", gap: 8 },
  boton: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "#E2E8F0", backgroundColor: "#fff" },
  botonFuerte: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 8, backgroundColor: "#1D4ED8" },
  botonPeligro: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 8, backgroundColor: "#B91C1C" },
  practica: { flexDirection: "row", alignItems: "center", gap: 6, alignSelf: "flex-start", minHeight: 40, paddingHorizontal: 12, borderRadius: 8, backgroundColor: "#EFF6FF" },
  textoAzul: { color: "#1D4ED8", fontWeight: "700" },
  textoBlanco: { color: "#fff", fontWeight: "700" },
  textoGris: { color: "#374151", fontWeight: "700" },
  peligroTexto: { color: "#B91C1C", fontWeight: "700" },
  tarjeta: { gap: 8, padding: 12, borderRadius: 12, backgroundColor: "#fff", borderWidth: 1, borderColor: "#E2E8F0" },
  tarjetaAbierta: { borderColor: "#93C5FD", backgroundColor: "#F8FBFF" },
  nombre: { flex: 1, fontSize: 16, fontWeight: "800", color: "#111827" },
  insignia: { fontSize: 11, fontWeight: "800", color: "#1D4ED8", backgroundColor: "#DBEAFE", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  detalle: { fontSize: 12, color: "#64748B" },
});
