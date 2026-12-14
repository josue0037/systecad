// Reportes y observaciones de un nodo compartido. Se publican sin revisión:
// un reporte (roto, fuera de lugar, distinto a la foto) lleva foto
// obligatoria; una observación (p. ej. cable pelado), opcional. Los descarta
// quien los publicó o un validador.
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Camera, MessageSquareWarning, X } from "lucide-react-native";
import PhotoPicker from "../topology-app/components/PhotoPicker";
import ImagePreview from "../topology-app/components/ImagePreview";
import type { ObjetoDetalle } from "../topology-app/components/DetalleEquipo";
import type { Photo } from "../topology-app/types";
import { confirmar } from "../lib/confirm";
import { descartarAviso, leerFoto, listarAvisos, publicarAviso, type Aviso, type MotivoReporte, type TipoAviso } from "./api";
import type { CuerpoAviso } from "./cola";
import { encolarAviso } from "./pendientes";
import { useCola } from "./sinConexion";

export const MOTIVOS: { id: MotivoReporte; texto: string }[] = [
  { id: "roto", texto: "Roto o dañado" },
  { id: "fuera-de-lugar", texto: "No está en su lugar" },
  { id: "distinto-a-foto", texto: "No está como en la foto" },
  { id: "otro", texto: "Otro problema" },
];
const textoMotivo = (m: MotivoReporte | null) => MOTIVOS.find(x => x.id === m)?.texto ?? "Reporte";
const MAXIMO_FOTOS = 4;
const NOTA_COLA = "Sin internet: tu reporte quedó guardado en este dispositivo y se publica solo cuando vuelva la señal.";

const fechaHora = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" });
};

const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
};

/** Reportes abiertos del nodo compartido; se recargan al publicar o descartar. */
export function useReportes(nodo: string | null) {
  const [avisos, setAvisos] = useState<Aviso[]>([]);
  const [error, setError] = useState<string | null>(null);
  // sin internet: fecha de la copia guardada que se está mostrando
  const [copia, setCopia] = useState<string | null>(null);
  const recargar = useCallback(async () => {
    if (!nodo) { setAvisos([]); setError(null); setCopia(null); return; }
    const r = await listarAvisos(nodo);
    if (r.ok) { setAvisos(r.datos.avisos); setError(null); setCopia(r.copia ?? null); } else setError(r.mensaje);
  }, [nodo]);
  useEffect(() => { void recargar(); }, [recargar]);
  // al volver el internet se leen otra vez (pueden traer lo que se mandó desde la cola)
  useEffect(() => {
    if (typeof window === "undefined") return;
    const alVolver = () => { setTimeout(() => void recargar(), 3000); };
    window.addEventListener?.("online", alVolver);
    return () => window.removeEventListener?.("online", alVolver);
  }, [recargar]);
  return { avisos, error, recargar, copia };
}

export type Reportes = ReturnType<typeof useReportes>;

function Foto({ id, n }: { id: string; n: number }) {
  const [uri, setUri] = useState<string | null | undefined>(undefined);
  useEffect(() => { let vivo = true; void leerFoto(id).then(u => { if (vivo) setUri(u); }); return () => { vivo = false; }; }, [id]);
  if (uri === undefined) return <View style={[styles.miniatura, styles.centro]}><ActivityIndicator color="#6B7280" /></View>;
  if (!uri) return <View style={[styles.miniatura, styles.centro]}><Text style={styles.meta}>Sin foto</Text></View>;
  return <ImagePreview uri={uri} accessibilityLabel={`Foto ${n + 1} del reporte`} imageStyle={styles.miniatura} />;
}

export function TarjetaReporte({ aviso, conObjetivo = false, onDescartar }: { aviso: Aviso; conObjetivo?: boolean; onDescartar?: () => void }) {
  const reporte = aviso.tipo === "reporte";
  return <View style={[styles.tarjeta, reporte ? styles.tarjetaReporte : styles.tarjetaObs]} testID={`reporte-${aviso.id}`}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Text style={[styles.etiqueta, { backgroundColor: reporte ? "#FEE2E2" : "#E0F2FE", color: reporte ? "#991B1B" : "#075985" }]}>
        {reporte ? textoMotivo(aviso.motivo) : "Observación"}</Text>
      {conObjetivo && aviso.objetivoNombre ? <Text style={[styles.meta, { flex: 1 }]} numberOfLines={1}>{aviso.objetivoNombre}</Text> : <View style={{ flex: 1 }} />}
    </View>
    <Text style={styles.texto} selectable>{aviso.texto}</Text>
    {aviso.fotos.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
      {aviso.fotos.map((f, n) => <Foto key={f} id={f} n={n} />)}
    </View> : null}
    <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
      <Text style={[styles.meta, { flex: 1 }]}>{aviso.autorNombre} · {fecha(aviso.fecha)} · v{aviso.version}</Text>
      {aviso.puedeDescartar && onDescartar ? <TouchableOpacity onPress={onDescartar} accessibilityRole="button" style={styles.descartar} testID={`reporte-descartar-${aviso.id}`}>
        <Text style={styles.descartarTexto}>Descartar</Text>
      </TouchableOpacity> : null}
    </View>
  </View>;
}

async function descartar(nodo: string, aviso: Aviso, reportes: Reportes, onError: (m: string) => void) {
  if (!confirmar(`¿Descartar ${aviso.tipo === "reporte" ? "el reporte" : "la observación"}? Deja de verse para todos y sus fotos se borran a los 90 días.`)) return;
  const r = await descartarAviso(nodo, aviso.id);
  if (r.ok) await reportes.recargar(); else onError(r.mensaje);
}

/** Va arriba de los Detalles de un equipo o caja de un nodo compartido: sus reportes y el botón para reportar. */
export function ReportesDeObjetivo({ nodo, nombreNodo, version, objeto, reportes }: { nodo: string; nombreNodo: string; version: number; objeto: ObjetoDetalle; reportes: Reportes }) {
  const [form, setForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nota, setNota] = useState<string | null>(null);
  const suyos = reportes.avisos.filter(a => a.objetivoId === objeto.id);
  return <View style={{ gap: 8 }} testID="detalle-reportes">
    <TouchableOpacity onPress={() => setForm(true)} accessibilityRole="button" style={styles.reportar} testID="detalle-reportar">
      <MessageSquareWarning size={16} color="#9A3412" />
      <Text style={styles.reportarTexto}>Reportar u observar</Text>
    </TouchableOpacity>
    {suyos.map(a => <TarjetaReporte key={a.id} aviso={a} onDescartar={() => void descartar(nodo, a, reportes, setError)} />)}
    {error ? <Text style={styles.error}>{error}</Text> : null}
    {nota ? <Text style={styles.copia} testID="reporte-en-cola">{nota}</Text> : null}
    <FormReporte visible={form} nodo={nodo} nombreNodo={nombreNodo} version={version} objeto={objeto} onCerrar={() => setForm(false)}
      onListo={enCola => { setForm(false); setNota(enCola ? NOTA_COLA : null); void reportes.recargar(); }} />
  </View>;
}

/** Botón compacto (tarjeta del cable): cuántos reportes tiene y, al tocarlo, sus reportes y el formulario. */
export function BotonReportes({ nodo, nombreNodo, version, objeto, reportes }: { nodo: string; nombreNodo: string; version: number; objeto: ObjetoDetalle; reportes: Reportes }) {
  const [abierto, setAbierto] = useState(false);
  const n = reportes.avisos.filter(a => a.objetivoId === objeto.id).length;
  return <>
    <TouchableOpacity onPress={() => setAbierto(true)} accessibilityRole="button" style={[styles.reportar, { minHeight: 36 }]} testID="cable-reportar">
      <MessageSquareWarning size={14} color="#9A3412" />
      <Text style={[styles.reportarTexto, { fontSize: 12 }]}>{n ? `Reportes (${n}) · reportar` : "Reportar u observar"}</Text>
    </TouchableOpacity>
    <Modal visible={abierto} transparent animationType="fade" onRequestClose={() => setAbierto(false)}>
      <View style={styles.fondo}>
        <View style={styles.hoja}>
          <View style={styles.encabezado}>
            <Text style={styles.titulo} numberOfLines={2}>Cable · {objeto.nombre}</Text>
            <TouchableOpacity onPress={() => setAbierto(false)} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar} testID="cable-reportes-cerrar"><X size={18} color="#374151" /></TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 14 }}>
            <ReportesDeObjetivo nodo={nodo} nombreNodo={nombreNodo} version={version} objeto={objeto} reportes={reportes} />
          </ScrollView>
        </View>
      </View>
    </Modal>
  </>;
}

/** Todos los reportes del nodo, y uno nuevo para el nodo completo. */
export function PanelReportes({ visible, nodo, nombre, version, reportes, onCerrar }: {
  visible: boolean; nodo: string; nombre: string; version: number; reportes: Reportes; onCerrar: () => void;
}) {
  const [form, setForm] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [nota, setNota] = useState<string | null>(null);
  useEffect(() => { if (visible) void reportes.recargar(); }, [visible]);
  const enCola = useCola().filter(e => e.nodo === nodo && e.tipo === "aviso");
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    <View style={styles.fondo}>
      <View style={styles.hoja} testID="panel-reportes">
        <View style={styles.encabezado}>
          <Text style={styles.titulo} numberOfLines={1}>Reportes · {nombre}</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar} testID="panel-reportes-cerrar"><X size={18} color="#374151" /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
          <Text style={styles.meta}>Para reportar un equipo, contenedor o cable, tócalo en el lienzo y usa Reportar u observar. Aquí puedes reportar algo del nodo en general.</Text>
          <TouchableOpacity onPress={() => setForm(true)} accessibilityRole="button" style={styles.reportar} testID="panel-reportes-nuevo">
            <MessageSquareWarning size={16} color="#9A3412" /><Text style={styles.reportarTexto}>Reportar algo del nodo</Text>
          </TouchableOpacity>
          {nota ? <Text style={styles.copia} testID="reporte-en-cola">{nota}</Text> : null}
          {reportes.copia ? <Text style={styles.copia} testID="reportes-copia">Sin internet: ves los reportes como estaban el {fechaHora(reportes.copia)}.</Text> : null}
          {enCola.length ? <View style={{ gap: 6 }} testID="reportes-en-cola">
            <Text style={styles.seccion}>Por enviar ({enCola.length})</Text>
            {enCola.map(e => e.tipo === "aviso" ? <View key={e.id} style={[styles.tarjeta, styles.tarjetaCola]}>
              <Text style={[styles.etiqueta, { alignSelf: "flex-start", backgroundColor: "#E5E7EB", color: "#374151" }]}>
                {e.cuerpo.tipo === "reporte" ? textoMotivo(e.cuerpo.motivo ?? null) : "Observación"}{e.cuerpo.objetivoNombre ? ` · ${e.cuerpo.objetivoNombre}` : ""}</Text>
              <Text style={styles.texto}>{e.cuerpo.texto}</Text>
              <Text style={styles.meta}>{e.estado === "esperando" ? "Se publica solo cuando vuelva el internet." : "Revisa Pendientes en la parte de arriba."} · v{e.cuerpo.version}</Text>
            </View> : null)}
          </View> : null}
          {reportes.error ? <Text style={styles.error}>{reportes.error}</Text> : null}
          {error ? <Text style={styles.error}>{error}</Text> : null}
          {!reportes.error && reportes.avisos.length === 0 ? <Text style={styles.meta}>No hay reportes ni observaciones abiertos.</Text> : null}
          {reportes.avisos.map(a => <TarjetaReporte key={a.id} aviso={a} conObjetivo onDescartar={() => void descartar(nodo, a, reportes, setError)} />)}
        </ScrollView>
      </View>
    </View>
    <FormReporte visible={form} nodo={nodo} nombreNodo={nombre} version={version} objeto={null} onCerrar={() => setForm(false)}
      onListo={enCola => { setForm(false); setNota(enCola ? NOTA_COLA : null); void reportes.recargar(); }} />
  </Modal>;
}

/**
 * Sin internet el reporte no se pierde: queda en la cola y se publica solo al
 * volver la red. `inicial`: uno de la cola que se corrige antes de mandarlo.
 */
export function FormReporte({ visible, nodo, nombreNodo, version, objeto, inicial, onCerrar, onListo }: {
  visible: boolean; nodo: string; nombreNodo: string; version: number; objeto: ObjetoDetalle | null; inicial?: CuerpoAviso;
  onCerrar: () => void; onListo: (enCola: boolean) => void;
}) {
  const [tipo, setTipo] = useState<TipoAviso>("reporte");
  const [motivo, setMotivo] = useState<MotivoReporte | null>(null);
  const [texto, setTexto] = useState("");
  const [fotos, setFotos] = useState<Photo[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!visible) return;
    setTipo(inicial?.tipo ?? "reporte"); setMotivo(inicial?.motivo ?? null); setTexto(inicial?.texto ?? "");
    setFotos((inicial?.fotos ?? []).map((uri, n) => ({ id: `cola-${n}`, uri }))); setError(null);
  }, [visible]);

  const falta = texto.trim().length < 3 ? "Describe lo que viste." :
    tipo === "reporte" && !motivo ? "Elige qué pasa." :
    tipo === "reporte" && fotos.length === 0 ? "Un reporte necesita al menos una foto." :
    fotos.length > MAXIMO_FOTOS ? `Máximo ${MAXIMO_FOTOS} fotos.` : null;

  const enviar = async () => {
    if (falta || enviando) return;
    setEnviando(true); setError(null);
    const r = await publicarAviso(nodo, {
      version, tipo, ...(tipo === "reporte" && motivo ? { motivo } : {}),
      ...(objeto ? { objetivoTipo: objeto.tipo, objetivoId: objeto.id, objetivoNombre: objeto.nombre.slice(0, 160) } : {}),
      texto: texto.trim(), fotos: fotos.map(f => f.uri),
    });
    if (!r.ok && r.sinRed) {
      // sin internet: espera en este dispositivo y se publica sola al volver la red
      const cuerpo: CuerpoAviso = { version, tipo, ...(tipo === "reporte" && motivo ? { motivo } : {}),
        ...(objeto ? { objetivoTipo: objeto.tipo, objetivoId: objeto.id, objetivoNombre: objeto.nombre.slice(0, 160) } : {}),
        texto: texto.trim(), fotos: fotos.map(f => f.uri) };
      const guardado = await encolarAviso(nodo, nombreNodo, cuerpo);
      setEnviando(false);
      if (guardado) onListo(true); else setError("No hay internet y este navegador no permite guardarlo para después. Intenta cuando tengas señal.");
      return;
    }
    setEnviando(false);
    if (r.ok) onListo(false); else setError(r.mensaje);
  };

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    <View style={styles.fondo}>
      <View style={styles.hoja} testID="form-reporte">
        <View style={styles.encabezado}>
          <Text style={styles.titulo} numberOfLines={2}>{objeto ? `Reportar · ${objeto.tipo === "cable" ? "cable " : ""}${objeto.nombre}` : "Reportar algo del nodo"}</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cancelar" style={styles.cerrar} testID="form-reporte-cerrar"><X size={18} color="#374151" /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
          <View style={{ flexDirection: "row", gap: 8 }}>
            {([["reporte", "Reporte"], ["observacion", "Observación"]] as const).map(([id, t]) =>
              <TouchableOpacity key={id} onPress={() => setTipo(id)} accessibilityRole="button" accessibilityState={{ selected: tipo === id }}
                style={[styles.opcion, tipo === id && styles.opcionActiva]} testID={`form-reporte-tipo-${id}`}>
                <Text style={[styles.opcionTexto, tipo === id && { color: "#fff" }]}>{t}</Text>
              </TouchableOpacity>)}
          </View>
          <Text style={styles.meta}>{tipo === "reporte"
            ? "Algo que hay que atender: un equipo o cable roto, fuera de lugar o distinto a la foto de la documentación. Foto obligatoria."
            : "Algo que los demás deben saber, como un cable pelado. La foto es opcional."}</Text>
          {tipo === "reporte" ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
            {MOTIVOS.map(m => <TouchableOpacity key={m.id} onPress={() => setMotivo(m.id)} accessibilityRole="button" accessibilityState={{ selected: motivo === m.id }}
              style={[styles.chip, motivo === m.id && styles.chipActivo]} testID={`form-reporte-motivo-${m.id}`}>
              <Text style={[styles.chipTexto, motivo === m.id && { color: "#fff" }]}>{m.texto}</Text>
            </TouchableOpacity>)}
          </View> : null}
          <TextInput value={texto} onChangeText={setTexto} multiline maxLength={2000} placeholder="¿Qué viste?" style={styles.entrada}
            accessibilityLabel="Descripción" testID="form-reporte-texto" />
          <PhotoPicker label={tipo === "reporte" ? `Fotos (al menos 1, máximo ${MAXIMO_FOTOS})` : `Fotos (opcional, máximo ${MAXIMO_FOTOS})`} photos={fotos} onChange={setFotos} subirAlLienzo={false} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <TouchableOpacity onPress={() => void enviar()} disabled={!!falta || enviando} accessibilityRole="button" accessibilityState={{ disabled: !!falta || enviando }}
            style={[styles.enviar, (falta || enviando) && { opacity: 0.5 }]} testID="form-reporte-enviar">
            {enviando ? <ActivityIndicator color="#fff" /> : <Camera size={16} color="#fff" />}
            <Text style={{ color: "#fff", fontWeight: "800" }}>{enviando ? "Enviando…" : "Publicar"}</Text>
          </TouchableOpacity>
          {falta ? <Text style={styles.meta}>{falta}</Text> : <Text style={styles.meta}>Lo verán todos los técnicos con acceso a este nodo. Si no hay internet, se guarda y se publica solo al volver la señal.</Text>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "center", alignItems: "center", padding: 12 },
  hoja: { width: "100%", maxWidth: 520, maxHeight: "90%", backgroundColor: "#F9FAFB", borderRadius: 14, overflow: "hidden" },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  titulo: { flex: 1, fontSize: 16, fontWeight: "800", color: "#111827" },
  cerrar: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  tarjeta: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, padding: 10, gap: 6, borderLeftWidth: 4 },
  tarjetaReporte: { borderColor: "#FECACA", borderLeftColor: "#DC2626" },
  tarjetaObs: { borderColor: "#BAE6FD", borderLeftColor: "#0284C7" },
  etiqueta: { fontSize: 11, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  texto: { color: "#1F2937", fontSize: 13 },
  meta: { color: "#6B7280", fontSize: 12 },
  miniatura: { width: 84, height: 84, borderRadius: 8, backgroundColor: "#F3F4F6" },
  centro: { alignItems: "center", justifyContent: "center" },
  descartar: { minHeight: 32, paddingHorizontal: 10, borderRadius: 8, borderWidth: 1, borderColor: "#D1D5DB", justifyContent: "center" },
  descartarTexto: { color: "#374151", fontWeight: "700", fontSize: 12 },
  reportar: { minHeight: 44, borderRadius: 8, flexDirection: "row", gap: 6, alignItems: "center", justifyContent: "center", borderWidth: 1, borderColor: "#FED7AA", backgroundColor: "#FFF7ED" },
  reportarTexto: { color: "#9A3412", fontWeight: "700" },
  opcion: { flex: 1, minHeight: 40, borderRadius: 8, borderWidth: 1.5, borderColor: "#115E59", alignItems: "center", justifyContent: "center" },
  opcionActiva: { backgroundColor: "#115E59" },
  opcionTexto: { color: "#115E59", fontWeight: "800" },
  chip: { borderWidth: 1.5, borderColor: "#DC2626", borderRadius: 999, paddingHorizontal: 10, minHeight: 34, justifyContent: "center" },
  chipActivo: { backgroundColor: "#DC2626" },
  chipTexto: { color: "#DC2626", fontWeight: "700", fontSize: 12 },
  entrada: { minHeight: 80, borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 10, backgroundColor: "#fff", textAlignVertical: "top" },
  enviar: { minHeight: 46, borderRadius: 10, backgroundColor: "#115E59", flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center" },
  error: { color: "#B91C1C", fontSize: 13 },
  copia: { color: "#92400E", backgroundColor: "#FEF3C7", padding: 8, borderRadius: 8, fontSize: 12 },
  seccion: { fontWeight: "800", color: "#374151", fontSize: 13 },
  tarjetaCola: { borderColor: "#D1D5DB", borderLeftColor: "#9CA3AF", borderStyle: "dashed" },
});
