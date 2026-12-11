// Historial de un nodo compartido y lo que solo puede hacer un validador:
// publicar su cambio sin revisión (con doble confirmación) y restaurar una
// versión anterior si un cambio fue un error. Nada se borra: cada acción es
// una versión nueva con el nombre de quien la hizo.
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { History, RotateCcw, ShieldAlert, X } from "lucide-react-native";
import { leerVersionCompartida, listarVersiones, publicarDirecto, restaurarVersion, type VersionResumen } from "./api";
import type { PropuestaLocal } from "./nodos";
import { instantanea } from "./sesion";
import { armarComparacion, compararConActual, CuerpoComparacion, HojaComparacion, type Comparacion } from "./PropuestasNodo";

/** "11 dic 2026, 18:45": en el historial importa también la hora. */
const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("es-MX", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit" });
};

const ORIGEN: Record<VersionResumen["origen"], { texto: (v: VersionResumen) => string; color: string; fondo: string }> = {
  inicial: { texto: v => `Versión inicial · la compartió ${v.aprobadoNombre}`, color: "#374151", fondo: "#F3F4F6" },
  propuesta: { texto: v => `Solicitud de ${v.propuestoNombre} · la aprobó ${v.aprobadoNombre}`, color: "#166534", fondo: "#DCFCE7" },
  directo: { texto: v => `Cambio directo de ${v.aprobadoNombre} (validador, sin revisión)`, color: "#92400E", fondo: "#FEF3C7" },
  restauracion: { texto: v => `${v.aprobadoNombre} restauró la versión ${v.restauraDe ?? "?"}`, color: "#1E40AF", fondo: "#DBEAFE" },
};

/**
 * Doble confirmación: primero se escribe qué cambió y se toca Publicar; luego
 * una segunda pantalla dice exactamente qué va a pasar y pide el sí final.
 */
export function Confirmacion({ paso, listo, falta, ocupado, error, primero, segundo, aviso, onPaso, onConfirmar, prefijo }: {
  paso: 1 | 2; listo: boolean; falta: string | null; ocupado: boolean; error: string | null;
  primero: string; segundo: string; aviso: string; onPaso: (p: 1 | 2) => void; onConfirmar: () => void; prefijo: string;
}) {
  return <View style={{ gap: 8 }}>
    {error ? <Text style={styles.error}>{error}</Text> : null}
    {paso === 1 ? <>
      <TouchableOpacity disabled={!listo} onPress={() => onPaso(2)} accessibilityRole="button" accessibilityState={{ disabled: !listo }}
        style={[styles.boton, { backgroundColor: "#B45309" }, !listo && { opacity: 0.5 }]} testID={`${prefijo}-paso1`}>
        <Text style={styles.botonTexto}>{primero}</Text>
      </TouchableOpacity>
      {falta ? <Text style={styles.meta}>{falta}</Text> : null}
    </> : <View style={styles.confirmar} testID={`${prefijo}-confirmar`}>
      <View style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        <ShieldAlert size={20} color="#92400E" />
        <Text style={[styles.texto, { flex: 1, color: "#78350F" }]}>{aviso}</Text>
      </View>
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchableOpacity disabled={ocupado} onPress={() => onPaso(1)} accessibilityRole="button" style={[styles.boton, styles.secundario, { flex: 1 }]} testID={`${prefijo}-volver`}>
          <Text style={{ color: "#374151", fontWeight: "700" }}>Volver</Text>
        </TouchableOpacity>
        <TouchableOpacity disabled={ocupado} onPress={onConfirmar} accessibilityRole="button" style={[styles.boton, { flex: 1, backgroundColor: "#B91C1C" }, ocupado && { opacity: 0.5 }]} testID={`${prefijo}-si`}>
          {ocupado ? <ActivityIndicator color="#fff" /> : null}
          <Text style={styles.botonTexto}>{ocupado ? "Un momento…" : segundo}</Text>
        </TouchableOpacity>
      </View>
    </View>}
  </View>;
}

/** Un validador publica el borrador que tiene abierto, sin revisión ni fotos. */
export function FormPublicar({ visible, propuesta, usuario, onCerrar, onPublicada }: {
  visible: boolean; propuesta: PropuestaLocal; usuario: string; onCerrar: () => void; onPublicada: (version: number) => void;
}) {
  const [comp, setComp] = useState<Comparacion | string | null>(null);
  const [texto, setTexto] = useState("");
  const [paso, setPaso] = useState<1 | 2>(1);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [actual, setActual] = useState<number | null>(null);

  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    setComp(null); setTexto(""); setPaso(1); setError(null); setOcupado(false);
    void compararConActual(propuesta.nodoId, propuesta.base, JSON.stringify(instantanea()), "Con tu cambio", "Editaste").then(r => {
      if (!vivo) return;
      setComp(r);
      void leerVersionCompartida(propuesta.nodoId, propuesta.base).then(v => { if (vivo && v.ok) setActual(v.datos.nodo.versionActual); });
    });
    return () => { vivo = false; };
  }, [visible, propuesta.nodoId, propuesta.base]);

  const lista = comp && typeof comp !== "string" ? comp : null;
  const falta = !lista ? "Revisando qué cambió…" : lista.conflictos.length ? "Hay piezas que chocan con la versión actual: descarta tu borrador y vuelve a editar." :
    !lista.cambios.length ? "Todavía no cambiaste nada." : texto.trim().length < 3 ? "Escribe qué cambiaste y por qué; queda en el historial." : null;

  const publicar = async () => {
    setOcupado(true); setError(null);
    const r = await publicarDirecto(propuesta.nodoId, { base: propuesta.base, datos: JSON.stringify(instantanea()), texto: texto.trim() });
    setOcupado(false);
    if (r.ok) onPublicada(r.datos.version); else { setError(r.mensaje); setPaso(1); }
  };

  return <HojaComparacion visible={visible} titulo={`Publicar sin revisión · ${propuesta.nombre}`} onCerrar={onCerrar} testID="form-publicar"
    pie={<Confirmacion paso={paso} listo={!falta} falta={falta} ocupado={ocupado} error={error} prefijo="publicar"
      primero="Publicar sin revisión" segundo="Sí, publicar para todos" onPaso={setPaso} onConfirmar={() => void publicar()}
      aviso={`¿Seguro? Vas a publicar ${actual ? `la versión ${actual + 1}` : "una versión nueva"} de ${propuesta.nombre} sin revisión ni fotos. Todos la verán de inmediato y quedará en el historial con tu nombre (${usuario}). Si fue un error, en Historial puedes restaurar la versión anterior.`} />}>
    <Text style={styles.meta}>Como validador puedes publicar tu cambio directo. Revisa abajo qué cambia: a la izquierda la versión actual y a la derecha cómo quedará.</Text>
    <TextInput value={texto} onChangeText={setTexto} multiline maxLength={2000} placeholder="¿Qué cambiaste y por qué? (p. ej. corregí el número de serie del router)"
      style={styles.entrada} accessibilityLabel="Qué cambiaste y por qué" testID="form-publicar-texto" editable={paso === 1} />
    {comp === null ? <ActivityIndicator color="#6B7280" /> : typeof comp === "string" ? <Text style={styles.error}>{comp}</Text> :
      <CuerpoComparacion comp={comp} conflictosTexto="Estas piezas también cambiaron en la versión actual y no se puede publicar así:" />}
  </HojaComparacion>;
}

/** Qué cambió en una versión (contra la anterior) o, para restaurarla, la actual contra ella. */
function VerVersion({ nodo, nombre, v, actual, validador, usuario, onCerrar, onRestaurada }: {
  nodo: string; nombre: string; v: VersionResumen; actual: number; validador: boolean; usuario: string;
  onCerrar: () => void; onRestaurada: (version: number) => void;
}) {
  const restaurable = validador && v.numero !== actual;
  const [modo, setModo] = useState<"ver" | "restaurar">("ver");
  const [comp, setComp] = useState<Comparacion | string | null>(null);
  const [motivo, setMotivo] = useState("");
  const [paso, setPaso] = useState<1 | 2>(1);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let vivo = true;
    setComp(null);
    const [a, b] = modo === "restaurar" ? [actual, v.numero] : [v.numero - 1, v.numero];
    void (async () => {
      if (a < 1) {
        const r = await leerVersionCompartida(nodo, b);
        if (vivo) setComp(r.ok ? armarComparacion(JSON.stringify({ formato: 1, datos: {} }), r.datos.version.datos, "Antes (vacío)", `Versión ${b}`) : r.mensaje);
        return;
      }
      const [ra, rb] = await Promise.all([leerVersionCompartida(nodo, a), leerVersionCompartida(nodo, b)]);
      if (!vivo) return;
      if (!ra.ok) { setComp(ra.mensaje); return; }
      if (!rb.ok) { setComp(rb.mensaje); return; }
      setComp(modo === "restaurar"
        ? armarComparacion(ra.datos.version.datos, rb.datos.version.datos, `Actual · versión ${a}`, `Al restaurar la versión ${b}`)
        : armarComparacion(ra.datos.version.datos, rb.datos.version.datos, `Versión ${a}`, `Versión ${b}`));
    })();
    return () => { vivo = false; };
  }, [modo, nodo, v.numero, actual]);

  const restaurar = async () => {
    setOcupado(true); setError(null);
    const r = await restaurarVersion(nodo, v.numero, motivo.trim());
    setOcupado(false);
    if (r.ok) onRestaurada(r.datos.version); else { setError(r.mensaje); setPaso(1); }
  };
  const o = ORIGEN[v.origen] ?? ORIGEN.propuesta;
  const falta = motivo.trim().length < 3 ? "Escribe por qué se restaura; queda en el historial." : null;

  return <HojaComparacion visible titulo={`${modo === "restaurar" ? "Restaurar" : "Versión"} ${v.numero} · ${nombre}`} onCerrar={onCerrar} testID="ver-version"
    pie={modo === "restaurar" ? <Confirmacion paso={paso} listo={!falta} falta={falta} ocupado={ocupado} error={error} prefijo="restaurar"
      primero={`Restaurar la versión ${v.numero}`} segundo="Sí, restaurar para todos" onPaso={setPaso} onConfirmar={() => void restaurar()}
      aviso={`¿Seguro? ${nombre} volverá a quedar como en la versión ${v.numero}. Se publica como la versión ${actual + 1}, con tu nombre (${usuario}); las versiones de en medio no se borran y se pueden restaurar después.`} />
      : restaurable ? <TouchableOpacity onPress={() => { setModo("restaurar"); setPaso(1); }} accessibilityRole="button" style={[styles.boton, { backgroundColor: "#1D4ED8" }]} testID="version-restaurar">
        <RotateCcw size={16} color="#fff" /><Text style={styles.botonTexto}>Restaurar esta versión</Text>
      </TouchableOpacity> : undefined}>
    <View style={styles.tarjeta}>
      <Text style={[styles.etiqueta, { color: o.color, backgroundColor: o.fondo, alignSelf: "flex-start" }]}>{o.texto(v)}</Text>
      <Text style={styles.meta}>{fecha(v.fecha)} · {v.equipos} equipos · {v.conexiones} cables</Text>
      <Text style={styles.texto} selectable>{v.resumen}</Text>
    </View>
    {modo === "restaurar" ? <>
      <Text style={styles.meta}>A la izquierda está la versión actual y a la derecha cómo quedará al restaurar la versión {v.numero}.</Text>
      <TextInput value={motivo} onChangeText={setMotivo} multiline maxLength={1000} placeholder="¿Por qué se restaura? (p. ej. el cambio de la versión anterior fue un error)"
        style={styles.entrada} accessibilityLabel="Motivo de la restauración" testID="restaurar-motivo" editable={paso === 1} />
    </> : null}
    {comp === null ? <ActivityIndicator color="#6B7280" /> : typeof comp === "string" ? <Text style={styles.error}>{comp}</Text> :
      <CuerpoComparacion key={modo} comp={comp} conflictosTexto="" />}
  </HojaComparacion>;
}

/** Todas las versiones del nodo, de la más nueva a la primera, con quién hizo cada una. */
export function PanelHistorial({ visible, nodo, nombre, version, validador, usuario, onCerrar, onRestaurada }: {
  visible: boolean; nodo: string; nombre: string; version: number; validador: boolean; usuario: string;
  onCerrar: () => void; onRestaurada: (version: number) => void;
}) {
  const [versiones, setVersiones] = useState<VersionResumen[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [abierta, setAbierta] = useState<VersionResumen | null>(null);
  const cargar = useCallback(async () => {
    setVersiones(null); setError(null);
    const r = await listarVersiones(nodo);
    if (r.ok) setVersiones(r.datos.versiones); else { setError(r.mensaje); setVersiones([]); }
  }, [nodo]);
  useEffect(() => { if (visible) void cargar(); }, [visible, cargar]);
  const actual = versiones?.[0]?.numero ?? version;

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    <View style={styles.fondo}>
      <View style={styles.hoja} testID="panel-historial">
        <View style={styles.encabezado}>
          <History size={18} color="#111827" />
          <Text style={styles.titulo} numberOfLines={1}>Historial · {nombre}</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar} testID="panel-historial-cerrar"><X size={18} color="#374151" /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
          <Text style={styles.meta}>{validador
            ? "Cada cambio queda con el nombre de quien lo hizo. Si uno fue un error, abre la versión buena y toca Restaurar: se publica como una versión nueva y no se borra nada."
            : "Cada cambio queda con el nombre de quien lo hizo. Toca una versión para ver qué cambió."}</Text>
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {versiones === null ? <ActivityIndicator color="#6B7280" /> : versiones.map(v => {
            const o = ORIGEN[v.origen] ?? ORIGEN.propuesta;
            return <TouchableOpacity key={v.numero} onPress={() => setAbierta(v)} accessibilityRole="button" style={styles.tarjeta} testID={`historial-v${v.numero}`}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6, flexWrap: "wrap" }}>
                <Text style={styles.numero}>v{v.numero}</Text>
                {v.numero === actual ? <Text style={[styles.etiqueta, { color: "#115E59", backgroundColor: "#CCFBF1" }]}>Actual</Text> : null}
                <Text style={[styles.etiqueta, { color: o.color, backgroundColor: o.fondo }]}>{o.texto(v)}</Text>
                <Text style={styles.meta}>{fecha(v.fecha)}</Text>
              </View>
              <Text style={styles.texto} numberOfLines={3}>{v.resumen}</Text>
            </TouchableOpacity>;
          })}
        </ScrollView>
      </View>
    </View>
    {abierta ? <VerVersion nodo={nodo} nombre={nombre} v={abierta} actual={actual} validador={validador} usuario={usuario}
      onCerrar={() => setAbierta(null)} onRestaurada={n => { setAbierta(null); onRestaurada(n); }} /> : null}
  </Modal>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "center", alignItems: "center", padding: 12 },
  hoja: { width: "100%", maxWidth: 620, maxHeight: "92%", backgroundColor: "#F9FAFB", borderRadius: 14, overflow: "hidden" },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  titulo: { flex: 1, fontSize: 16, fontWeight: "800", color: "#111827" },
  cerrar: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  tarjeta: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 10, gap: 6 },
  numero: { fontWeight: "900", color: "#111827", fontSize: 15 },
  etiqueta: { fontSize: 11, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  texto: { color: "#1F2937", fontSize: 13 },
  meta: { color: "#6B7280", fontSize: 12 },
  entrada: { minHeight: 72, borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 10, backgroundColor: "#fff", textAlignVertical: "top" },
  boton: { minHeight: 44, borderRadius: 10, flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  botonTexto: { color: "#fff", fontWeight: "800" },
  secundario: { borderWidth: 1.5, borderColor: "#D1D5DB", backgroundColor: "#fff" },
  confirmar: { gap: 10, padding: 10, borderRadius: 10, backgroundColor: "#FFFBEB", borderWidth: 1.5, borderColor: "#F59E0B" },
  error: { color: "#B91C1C", fontSize: 13 },
});
