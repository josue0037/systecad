import React, { useCallback, useEffect, useState } from "react";
import { ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Archive, ArchiveRestore, ChevronDown, ChevronUp, Download, FilePlus2, FolderInput, MapPin, Pencil, RefreshCw, Trash2, Undo2, Upload, Users } from "lucide-react-native";
import type { ResumenNodo } from "./nodos";
import { listarCompartidos, recuperarNodo, type NodoArchivado, type NodoCompartidoResumen } from "./api";
import { ModalArchivar } from "./ArchivarNodo";
import { guardarCopiasCompartidos, leerEstadoDescarga } from "./pendientes";
import { textoDescarga, type AvanceDescarga, type EstadoDescarga } from "./descarga";
import { confirmar } from "../lib/confirm";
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
  /** Un validador puede compartir sus nodos (versión 1 en el servidor). */
  validador: boolean;
  /** Nodo compartido que se está viendo, o null. */
  compartidoAbierto: string | null;
  onVerCompartido: (id: string) => void;
  /** true si se compartió (la lista de compartidos se vuelve a leer). */
  onCompartir: (id: string) => Promise<boolean>;
}

const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

/**
 * Mis nodos: las topologías de campo, guardadas en este navegador. Práctica
 * (el lienzo de siempre) no se toca al abrir, crear o borrar un nodo.
 */
export default function MisNodos({ version, abierto, onAbrir, onPractica, onImportar, onDescargar, onAviso, validador, compartidoAbierto, onVerCompartido, onCompartir }: Props) {
  const almacen = almacenNodos();
  const [lista, setLista] = useState<ResumenNodo[] | null>(null);
  const [nombre, setNombre] = useState("");
  const [renombrando, setRenombrando] = useState<{ id: string; texto: string } | null>(null);
  const [borrando, setBorrando] = useState<{ id: string; texto: string } | null>(null);

  const leer = useCallback(() => {
    if (!almacen) { setLista([]); return; }
    almacen.listar().then(l => setLista(l.filter(n => !n.propuesta))).catch(() => { setLista([]); onAviso("No se pudo leer Mis nodos en este navegador."); });
  }, [almacen, onAviso]);
  useEffect(leer, [leer, version]);

  // Compartidos: la versión oficial de cada nodo, en el servidor. Sin servidor la sección no aparece.
  const [compartidos, setCompartidos] = useState<NodoCompartidoResumen[] | null>(null);
  const [errorCompartidos, setErrorCompartidos] = useState<string | null>(null);
  const [archivados, setArchivados] = useState<NodoArchivado[]>([]);
  const [verArchivados, setVerArchivados] = useState(false);
  const [archivando, setArchivando] = useState<{ id: string; nombre: string } | null>(null);
  const [sinServidor, setSinServidor] = useState(false);
  // sin internet: la lista es la copia guardada en esta fecha
  const [copia, setCopia] = useState<string | null>(null);
  // qué nodos compartidos ya están en este dispositivo y cómo va la descarga
  const [guardados, setGuardados] = useState<EstadoDescarga>({ versiones: {}, fecha: null });
  const [avance, setAvance] = useState<AvanceDescarga | null>(null);
  const descargar = useCallback(async (nodos: NodoCompartidoResumen[]) => {
    const fin = await guardarCopiasCompartidos(nodos, a => setAvance(a));
    setGuardados(await leerEstadoDescarga());
    setAvance(fin.hechos === fin.total && !fin.fallidas ? null : fin);
  }, []);
  useEffect(() => { void leerEstadoDescarga().then(setGuardados); }, [version]);
  const leerCompartidos = useCallback(() => {
    setErrorCompartidos(null);
    listarCompartidos().then(r => {
      if (r.ok) {
        setCompartidos(r.datos.nodos); setArchivados(r.datos.archivados ?? []); setSinServidor(false); setCopia(r.copia ?? null);
        // con internet se guarda la última versión de cada nodo para abrirlo en la torre sin señal
        if (!r.copia) void descargar(r.datos.nodos);
      }
      else { setCompartidos([]); setSinServidor(!!r.sinServidor); setErrorCompartidos(r.sinRed ? "Sin internet, y este dispositivo todavía no tiene copia de los nodos compartidos. Ábrelos una vez con señal para guardarlos." : r.mensaje); }
    });
  }, [descargar]);
  useEffect(leerCompartidos, [leerCompartidos, version]);
  const compartir = async (id: string) => { if (await onCompartir(id)) leerCompartidos(); };
  const recuperar = async (a: NodoArchivado) => {
    if (!confirmar(`¿Recuperar «${a.nombre}»? Volverá a salir en Mis nodos para todos.`)) return;
    const r = await recuperarNodo(a.id);
    if (r.ok) { onAviso(`Recuperaste «${a.nombre}»: ya sale otra vez en Compartidos.`); leerCompartidos(); } else onAviso(r.mensaje);
  };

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

      {sinServidor ? null : <View style={styles.crear} testID="nodos-compartidos">
        <View style={styles.fila}>
          <Users size={16} color="#115E59" />
          <Text style={[styles.subtitulo, { flex: 1 }]}>Compartidos</Text>
          <TouchableOpacity onPress={leerCompartidos} style={styles.boton} accessibilityRole="button" accessibilityLabel="Volver a leer los nodos compartidos">
            <RefreshCw size={15} color="#1D4ED8" />
          </TouchableOpacity>
        </View>
        <Text style={styles.nota}>La versión oficial de cada nodo, la misma para todos los técnicos. Se abre solo para ver. Con internet se descargan a este dispositivo, con sus fotos, para abrirlos sin señal; solo se vuelve a bajar lo que cambió.</Text>
        {compartidos && compartidos.length && !errorCompartidos ? <View style={styles.descarga} testID="compartidos-descarga">
          <Text style={[styles.nota, { flex: 1 }]} testID="compartidos-descarga-estado">{textoDescarga(compartidos, guardados, avance)}</Text>
          {copia || (avance && avance.hechos < avance.total && !avance.sinRed) ? null
            : <TouchableOpacity onPress={() => void descargar(compartidos)} style={styles.boton} accessibilityRole="button" testID="compartidos-descargar"
              accessibilityLabel="Descargar los nodos compartidos a este dispositivo">
              <Download size={15} color="#1D4ED8" /><Text style={styles.textoAzul}>Descargar</Text>
            </TouchableOpacity>}
        </View> : null}
        {copia ? <Text style={styles.copia} testID="compartidos-copia">Sin internet: ves la copia guardada el {fecha(copia)}. Puedes abrirlos, reportar y pedir cambios; se mandan al volver la señal.</Text> : null}
        {compartidos === null ? <Text style={styles.nota}>Leyendo…</Text>
          : errorCompartidos ? <Text style={styles.peligroTexto} testID="compartidos-error">{errorCompartidos}</Text>
          : compartidos.length === 0 ? <Text style={styles.nota} testID="compartidos-vacio">
            {validador ? "Todavía no hay nodos compartidos. Comparte uno de tus nodos con el botón Compartir." : "Todavía no hay nodos compartidos."}</Text>
          : compartidos.map(c => <View key={c.id} style={[styles.tarjeta, c.id === compartidoAbierto && styles.tarjetaAbierta]} testID={`compartido-${c.nombre}`}>
            <View style={styles.fila}>
              <Text style={styles.nombre} numberOfLines={1}>{c.nombre}</Text>
              <Text style={styles.insigniaVersion}>v{c.version}</Text>
              {c.visibilidad === "restringido" ? <Text style={styles.insignia}>Restringido</Text> : null}
              {guardados.versiones[c.id] === c.version ? <Text style={styles.insigniaGuardado} testID={`compartido-guardado-${c.nombre}`}>En este dispositivo</Text>
                : guardados.versiones[c.id] ? <Text style={styles.insignia}>Copia de v{guardados.versiones[c.id]}</Text> : null}
              {c.pendientes ? <Text style={styles.insigniaPendiente} testID={`compartido-pendientes-${c.nombre}`}>
                {validador ? `${c.pendientes} por revisar` : c.pendientes === 1 ? "Tu solicitud en revisión" : `${c.pendientes} solicitudes tuyas en revisión`}</Text> : null}
            </View>
            <Text style={styles.detalle}>{c.equipos} {c.equipos === 1 ? "equipo" : "equipos"} · {c.conexiones} {c.conexiones === 1 ? "cable" : "cables"} · {fecha(c.actualizado)}{c.aprobadoNombre ? ` · aprobó ${c.aprobadoNombre}` : ""}</Text>
            {c.resumen ? <Text style={styles.detalle}>{c.resumen}</Text> : null}
            {c.id === compartidoAbierto ? null : <View style={styles.fila}>
              <TouchableOpacity onPress={() => onVerCompartido(c.id)} style={styles.botonCompartido} accessibilityRole="button" testID={`compartido-ver-${c.nombre}`}>
                <Text style={styles.textoBlanco}>Ver</Text>
              </TouchableOpacity>
              {validador ? <TouchableOpacity onPress={() => setArchivando({ id: c.id, nombre: c.nombre })} style={styles.boton} accessibilityRole="button"
                accessibilityLabel={`Archivar ${c.nombre}`} testID={`compartido-archivar-${c.id}`}>
                <Archive size={15} color="#92400E" /><Text style={{ color: "#92400E", fontWeight: "700" }}>Archivar</Text>
              </TouchableOpacity> : null}
            </View>}
          </View>)}
        {validador && archivados.length ? <View style={{ gap: 8 }}>
          <TouchableOpacity onPress={() => setVerArchivados(!verArchivados)} accessibilityRole="button" accessibilityState={{ expanded: verArchivados }}
            style={styles.fila} testID="compartidos-archivados">
            {verArchivados ? <ChevronUp size={16} color="#6B7280" /> : <ChevronDown size={16} color="#6B7280" />}
            <Text style={[styles.nota, { fontWeight: "700" }]}>Archivados ({archivados.length}) · solo los ven los validadores</Text>
          </TouchableOpacity>
          {verArchivados ? archivados.map(a => <View key={a.id} style={[styles.tarjeta, { opacity: 0.85 }]} testID={`archivado-${a.id}`}>
            <View style={styles.fila}>
              <Text style={styles.nombre} numberOfLines={1}>{a.nombre}</Text>
              <Text style={styles.insigniaVersion}>v{a.version}</Text>
            </View>
            <Text style={styles.detalle}>Lo archivó {a.archivadoNombre || "un validador"} · {fecha(a.archivado)}{a.motivo ? ` · ${a.motivo}` : ""}</Text>
            <View style={styles.fila}>
              {a.id === compartidoAbierto ? null : <TouchableOpacity onPress={() => onVerCompartido(a.id)} style={styles.boton} accessibilityRole="button" testID={`archivado-ver-${a.id}`}>
                <Text style={styles.textoAzul}>Ver</Text>
              </TouchableOpacity>}
              <TouchableOpacity onPress={() => void recuperar(a)} style={styles.boton} accessibilityRole="button" testID={`archivado-recuperar-${a.id}`}>
                <ArchiveRestore size={15} color="#166534" /><Text style={{ color: "#166534", fontWeight: "700" }}>Recuperar</Text>
              </TouchableOpacity>
            </View>
          </View>) : null}
        </View> : null}
        <ModalArchivar nodo={archivando} onCerrar={() => setArchivando(null)}
          onArchivado={n => { setArchivando(null); onAviso(`Archivaste «${n}». Ya no sale en Compartidos; lo puedes recuperar en Archivados.`); leerCompartidos(); }} />
      </View>}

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
              {validador && !sinServidor ? <TouchableOpacity onPress={() => compartir(n.id)} style={styles.boton} accessibilityRole="button" accessibilityLabel={`Compartir ${n.nombre} con todos los técnicos`} testID={`nodo-compartir-${n.nombre}`}>
                <Upload size={15} color="#115E59" /><Text style={{ color: "#115E59", fontWeight: "700" }}>Compartir</Text>
              </TouchableOpacity> : null}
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
  insigniaPendiente: { fontSize: 11, fontWeight: "800", color: "#92400E", backgroundColor: "#FEF3C7", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  insigniaVersion: { fontSize: 11, fontWeight: "800", color: "#115E59", backgroundColor: "#CCFBF1", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  copia: { fontSize: 12, color: "#92400E", backgroundColor: "#FEF3C7", padding: 8, borderRadius: 8 },
  descarga: { flexDirection: "row", alignItems: "center", gap: 8, flexWrap: "wrap" },
  insigniaGuardado: { fontSize: 11, fontWeight: "800", color: "#166534", backgroundColor: "#DCFCE7", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999 },
  botonCompartido: { flexDirection: "row", alignItems: "center", gap: 6, minHeight: 40, paddingHorizontal: 14, borderRadius: 8, backgroundColor: "#115E59" },
});
