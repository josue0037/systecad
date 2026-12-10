import React, { useEffect, useState } from "react";
import { Linking, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Box, Cable, Building2, ExternalLink, X } from "lucide-react-native";
import { describirAlimentacion, type FichaModelo } from "@compuzells/core";
import type { Building, Container, DeviceInstance, DeviceModel, DeviceStatus, Marca } from "../types";
import { clavePuerto, COLOR_ESTADO, fechaCorta, motivosPuerto, TEXTO_ESTADO, textoMarca, unidadPuerto } from "../utils/estados";
import EditorMarca from "./EditorMarca";
import { HOJA } from "./estilosHoja";
import ImagePreview from "./ImagePreview";

/** Lo que se muestra: un equipo o una caja (contenedor o edificio) con lo que tiene dentro. */
export type Detalle =
  | { tipo: "equipo"; equipo: DeviceInstance; modelo?: DeviceModel; ficha?: FichaModelo; cables: number; cablesMarcados?: number }
  | { tipo: "caja"; caja: Container | Building; esEdificio: boolean; tipoCaja?: string; dentro: string[] };

/** A qué parte del nodo se refieren los Detalles abiertos. */
export interface ObjetoDetalle { tipo: "equipo" | "contenedor" | "edificio" | "cable"; id: string; nombre: string }

interface Props {
  detalle: Detalle | null;
  /** Se muestra arriba del contenido (p. ej. reportes y observaciones de un nodo compartido). */
  extra?: React.ReactNode;
  onClose: () => void;
  /** Abre la lista de conexiones del equipo. */
  onConexiones?: () => void;
  /** Abre el contenedor (solo contenedores). */
  onAbrir?: () => void;
  /**
   * hoja: sube desde abajo con velo (teléfono). lateral: panel a la derecha del lienzo (escritorio).
   * flotante: el mismo panel encima del lienzo, sin velo (pantallas medianas).
   */
  modo?: "hoja" | "lateral" | "flotante";
  /** Documentación en campo; sin ellos (ejemplo) el estado y las marcas solo se leen. */
  onEstado?: (status: DeviceStatus, motivo?: string) => void;
  onMarcarPuerto?: (clave: string, marca: Marca | null) => void;
  autor?: string;
}

type Campo = Pick<Props, "onEstado" | "onMarcarPuerto" | "autor">;

/** Paneles, baterías y controladores son la fuente misma; sin entrada de energía (splitter, ODF, antena) no hay nada que explicar. */
const seAlimenta = (ficha: FichaModelo) => !["panel-fv", "bateria", "controlador-mppt"].includes(ficha.rol) &&
  (["linea-ca", "linea-cd", "toma", "eliminador", "inyector-fuente", "convertidor-cd"].includes(ficha.rol) ||
    ficha.puertos.some(p => p.sentido === "entrada" && ["carga-cd", "bateria", "ac", "poe-in"].includes(p.tipo)));

/** Hoja de solo lectura con los datos de un equipo o de una caja: sirve en el ejemplo y desde "Detalles". */
export default function DetalleEquipo({ modo = "hoja", ...props }: Props) {
  if (!props.detalle) return null;
  return modo === "hoja" ? <HojaDetalle {...props} /> : <PanelDetalle {...props} flotante={modo === "flotante"} />;
}

export const tituloDe = (detalle: Detalle) => detalle.tipo === "equipo"
  ? detalle.modelo?.name ?? detalle.ficha?.modelo ?? "Equipo" : detalle.caja.name;

function HojaDetalle({ detalle, onClose, onConexiones, onAbrir, extra, ...campo }: Props) {
  if (!detalle) return null;
  return (
    <Modal visible transparent animationType="fade" onRequestClose={onClose}>
      <View style={styles.fondo}>
        <TouchableOpacity style={StyleSheet.absoluteFill} onPress={onClose} accessibilityLabel="Cerrar detalles" />
        <View style={styles.hoja} testID="detalle-equipo">
          <View style={styles.encabezado}>
            <Text style={styles.titulo} numberOfLines={2}>{tituloDe(detalle)}</Text>
            <TouchableOpacity onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar} testID="detalle-cerrar">
              <X size={18} color="#374151" />
            </TouchableOpacity>
          </View>
          <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }}>
            {extra}
            {detalle.tipo === "equipo" ? <ContenidoEquipo d={detalle} onConexiones={onConexiones} {...campo} />
              : <ContenidoCaja d={detalle} onAbrir={onAbrir} />}
          </ScrollView>
        </View>
      </View>
    </Modal>
  );
}

/** En escritorio: panel junto al lienzo sin velo, como el del "!"; sigue al equipo que se toque y Esc lo cierra. */
function PanelDetalle({ detalle, onClose, onConexiones, onAbrir, flotante, extra, ...campo }: Props & { flotante: boolean }) {
  useEffect(() => {
    if (Platform.OS !== "web" || typeof document === "undefined") return;
    const tecla = (e: KeyboardEvent) => { if (e.key === "Escape") { e.preventDefault(); onClose(); } };
    document.addEventListener("keydown", tecla);
    return () => document.removeEventListener("keydown", tecla);
  }, [onClose]);
  if (!detalle) return null;
  return <View style={[styles.panel, flotante && styles.flotante]} testID="detalle-equipo"
    accessibilityRole={"complementary" as any} accessibilityLabel={`Detalles de ${tituloDe(detalle)}`}>
    <View style={styles.encabezadoPanel}>
      <Text style={styles.titulo} numberOfLines={2}>{tituloDe(detalle)}</Text>
      <Pressable onPress={onClose} accessibilityRole="button" accessibilityLabel="Cerrar detalles (Esc)" testID="detalle-cerrar"
        style={({ hovered, focused }: any) => [styles.cerrarPanel, (hovered || focused) && styles.cerrarActivo]}>
        <X size={18} color={HOJA.tinta2} />
      </Pressable>
    </View>
    <ScrollView contentContainerStyle={{ padding: 16, gap: 12 }}>
      {extra}
      {detalle.tipo === "equipo" ? <ContenidoEquipo d={detalle} onConexiones={onConexiones} alto={200} {...campo} />
        : <ContenidoCaja d={detalle} onAbrir={onAbrir} />}
    </ScrollView>
  </View>;
}

function ContenidoEquipo({ d, onConexiones, alto, onEstado, onMarcarPuerto, autor }: { d: Extract<Detalle, { tipo: "equipo" }>; onConexiones?: () => void; alto?: number } & Campo) {
  const { modelo, ficha, equipo } = d;
  const [abierto, setAbierto] = useState<string | null>(null);
  const ayuda = ficha && seAlimenta(ficha) ? describirAlimentacion(ficha, equipo.ajustes) : undefined;
  const fuente = modelo?.source ?? ficha?.fidelidad.fuente;
  return <>
    <EstadoEquipo equipo={equipo} ficha={ficha} cablesMarcados={d.cablesMarcados ?? 0} onEstado={onEstado} />
    {modelo?.photo ? <ImagePreview uri={modelo.photo} accessibilityLabel={`Foto de ${modelo.name}`} imageStyle={[styles.foto, alto ? { height: alto } : null]} style={{ alignSelf: "stretch" }} testID="detalle-foto" /> : null}
    <Text style={styles.sub}>{[modelo?.brand ?? ficha?.marca, modelo?.model ?? ficha?.modelo].filter(Boolean).join(" · ")}</Text>
    <DatosEquipo equipo={equipo} ficha={ficha} />
    {onConexiones ? <TouchableOpacity onPress={onConexiones} accessibilityRole="button" style={styles.boton} testID="detalle-conexiones">
      <Cable size={16} color="#1D4ED8" /><Text style={styles.botonTexto}>Conexiones ({d.cables})</Text>
    </TouchableOpacity> : null}
    {modelo?.specifications?.length ? <View style={styles.caja}>
      <Text style={styles.seccion}>Especificaciones</Text>
      {modelo.specifications.map((e, n) => <Text key={n} style={styles.linea}>• {e}</Text>)}
    </View> : null}
    {ayuda ? <View style={styles.caja} testID="detalle-alimentacion">
      <Text style={styles.seccion}>{ayuda.titulo}</Text>
      {ayuda.pasos.map((p, n) => <Text key={n} style={styles.linea}>{n + 1}. {p}</Text>)}
      {ayuda.advertencia ? <Text style={styles.advertencia}>{ayuda.advertencia}</Text> : null}
    </View> : null}
    {ficha ? <View style={styles.caja}>
      <Text style={styles.seccion}>Puertos ({ficha.puertos.length})</Text>
      {onMarcarPuerto ? <Text style={styles.meta}>Toca un puerto para marcarlo como No funciona o Deshabilitado.</Text> : null}
      {ficha.puertos.map(p => {
        const clave = clavePuerto(ficha, p.id);
        // en un jack, el polo − comparte la marca del +: se marca desde el +
        const marca = equipo.puertosEstado?.[clave], esPrincipal = clave === p.id;
        const fila = <Text style={styles.linea}>
          {marca ? <Text style={{ color: COLOR_ESTADO[marca.estado], fontWeight: "900" }}>{marca.estado === "no-funciona" ? "✕ " : "— "}</Text> : null}
          {p.nombre}{p.polaridad ? ` (${p.polaridad === "+" ? "+" : "−"})` : ""} · {p.conector.familia}{p.conector.genero ? ` ${p.conector.genero}` : ""}
          {marca ? <Text style={{ color: COLOR_ESTADO[marca.estado], fontWeight: "700" }}> · {TEXTO_ESTADO[marca.estado]}{marca.motivo ? `: ${marca.motivo}` : ""}</Text> : null}
        </Text>;
        if (!onMarcarPuerto || !esPrincipal) return <View key={p.id}>{fila}</View>;
        return <View key={p.id}>
          <TouchableOpacity onPress={() => setAbierto(abierto === p.id ? null : p.id)} accessibilityRole="button" testID={`detalle-puerto-${p.id}`}
            accessibilityState={{ expanded: abierto === p.id }} style={styles.filaPuerto}>{fila}</TouchableOpacity>
          {abierto === p.id ? <EditorMarca titulo={`Estado de ${p.nombre}`} marca={marca} motivos={motivosPuerto(p)} unidad={unidadPuerto(p)} autor={autor}
            efecto="no admite cables nuevos" onCambiar={m => onMarcarPuerto(clave, m)} testID="detalle-estado-puerto" /> : null}
        </View>;
      })}
    </View> : null}
    {fuente ? fuente.startsWith("https://")
      ? <TouchableOpacity onPress={() => Linking.openURL(fuente)} accessibilityRole="link" style={styles.enlace} testID="detalle-fuente">
        <ExternalLink size={14} color="#1D4ED8" /><Text style={styles.fuente} numberOfLines={2}>Ficha del proveedor: {fuente}</Text>
      </TouchableOpacity>
      : <Text style={styles.sub}>Fuente: {fuente}</Text> : null}
  </>;
}

const ESTADOS: { id: DeviceStatus; texto: string; color: string }[] = [
  { id: "operativo", texto: "Operativo", color: "#16A34A" },
  { id: "mantenimiento", texto: "Mantenimiento", color: "#D97706" },
  { id: "falla", texto: "Falla", color: "#DC2626" },
  { id: "retirado", texto: "Retirado", color: "#6B7280" },
];

/**
 * Estado del equipo: lo decide el técnico, nunca cambia solo. Si tiene puertos
 * o cables marcados se le dice, pero el botón lo aprieta él.
 */
function EstadoEquipo({ equipo, ficha, cablesMarcados, onEstado }: { equipo: DeviceInstance; ficha?: FichaModelo; cablesMarcados: number; onEstado?: Campo["onEstado"] }) {
  const [motivo, setMotivo] = useState(equipo.estadoCambio?.motivo ?? "");
  useEffect(() => setMotivo(equipo.estadoCambio?.motivo ?? ""), [equipo.estadoCambio?.fecha]);
  const marcas = Object.entries(equipo.puertosEstado ?? {});
  const nombre = (id: string) => ficha?.puertos.find(p => p.id === id)?.nombre ?? id;
  const problemas = [marcas.length ? `${marcas.length} ${marcas.length === 1 ? "puerto" : "puertos"}` : "",
    cablesMarcados ? `${cablesMarcados} ${cablesMarcados === 1 ? "cable" : "cables"}` : ""].filter(Boolean).join(" y ");
  const guardarMotivo = () => { if (motivo.trim() !== (equipo.estadoCambio?.motivo ?? "")) onEstado?.(equipo.status, motivo.trim() || undefined); };
  return <>
    <View style={styles.caja} testID="detalle-estado">
      <Text style={styles.seccion}>Estado del equipo</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {ESTADOS.map(e => {
          const activo = equipo.status === e.id;
          return <TouchableOpacity key={e.id} disabled={!onEstado} onPress={() => !activo && onEstado?.(e.id)} accessibilityRole="button"
            accessibilityState={{ selected: activo }} testID={`detalle-estado-${e.id}`}
            style={[styles.chip, { borderColor: e.color }, activo && { backgroundColor: e.color }]}>
            <Text style={{ color: activo ? "#fff" : e.color, fontWeight: "700", fontSize: 12 }}>{e.texto}</Text>
          </TouchableOpacity>;
        })}
      </View>
      {equipo.estadoCambio ? <Text style={styles.meta}>Cambiado {fechaCorta(equipo.estadoCambio.fecha)}{equipo.estadoCambio.autor ? ` · ${equipo.estadoCambio.autor}` : ""}
        {!onEstado && equipo.estadoCambio.motivo ? ` · ${equipo.estadoCambio.motivo}` : ""}</Text> : null}
      {onEstado && equipo.estadoCambio ? <TextInput value={motivo} onChangeText={setMotivo} onBlur={guardarMotivo} onSubmitEditing={guardarMotivo}
        placeholder="¿Por qué cambió? (opcional)" style={styles.entrada} maxLength={300} accessibilityLabel="Motivo del cambio de estado" testID="detalle-estado-motivo" /> : null}
      {problemas ? <Text style={styles.meta} testID="detalle-problemas">
        {ESTADOS.find(e => e.id === equipo.status)?.texto} · {problemas} con problema.{equipo.status === "operativo" ? " El estado no cambia solo: si ya no da servicio, márcalo en Falla." : ""}
      </Text> : null}
    </View>
    {marcas.length ? <View style={styles.caja} testID="detalle-puertos-problema">
      <Text style={styles.seccion}>Puertos con problema ({marcas.length})</Text>
      {marcas.map(([id, m]) => <View key={id} style={{ flexDirection: "row", gap: 8, alignItems: "flex-start" }}>
        <View style={{ width: 10, height: 10, borderRadius: 5, marginTop: 4, backgroundColor: COLOR_ESTADO[m.estado] }} />
        <View style={{ flex: 1 }}>
          <Text style={styles.linea}><Text style={{ fontWeight: "800" }}>{nombre(id)}</Text> · {textoMarca(m)}</Text>
          {m.nota ? <Text style={styles.meta}>{m.nota}</Text> : null}
        </View>
      </View>)}
    </View> : null}
  </>;
}

/** Lo que el técnico registró del equipo: ajustes, configuración, serie, notas y fotos. Siempre se lee aquí, también en solo lectura. */
function DatosEquipo({ equipo, ficha }: { equipo: DeviceInstance; ficha?: FichaModelo }) {
  const ajustes = (ficha?.ajustes ?? []).map(a => {
    const valor = equipo.ajustes?.[a.id] ?? a.defecto;
    return { nombre: a.nombre, valor: a.opciones.find(o => o.valor === valor)?.etiqueta ?? valor };
  });
  const config = (equipo.config ?? []).filter(c => c.value.trim());
  const notas = [["Ubicación", equipo.locationNote], ["Observaciones", equipo.observations], ["Notas", equipo.notes]]
    .filter((n): n is [string, string] => !!n[1]?.trim());
  return <>
    {ajustes.length || config.length || equipo.serialNumber ? <View style={styles.caja} testID="detalle-configuracion">
      <Text style={styles.seccion}>Configuración</Text>
      {equipo.serialNumber ? <Fila clave="Número de serie" valor={equipo.serialNumber} /> : null}
      {ajustes.map((a, n) => <Fila key={`a${n}`} clave={a.nombre} valor={a.valor} />)}
      {config.map((c, n) => <Fila key={`c${n}`} clave={c.key} valor={c.value} />)}
    </View> : null}
    <Notas notas={notas} fotos={equipo.photos} nombre="del equipo" />
  </>;
}

function Fila({ clave, valor }: { clave: string; valor: string }) {
  return <Text style={styles.linea} selectable><Text style={{ fontWeight: "700" }}>{clave}:</Text> {valor}</Text>;
}

function Notas({ notas, fotos, nombre }: { notas: [string, string][]; fotos?: { id: string; uri: string }[]; nombre: string }) {
  return <>
    {notas.length ? <View style={styles.caja} testID="detalle-notas">
      {notas.map(([clave, texto]) => <View key={clave}><Text style={styles.seccion}>{clave}</Text><Text style={styles.linea} selectable>{texto}</Text></View>)}
    </View> : null}
    {fotos?.length ? <View style={styles.caja} testID="detalle-fotos">
      <Text style={styles.seccion}>Fotos ({fotos.length})</Text>
      <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
        {fotos.map((f, n) => <ImagePreview key={f.id} uri={f.uri} accessibilityLabel={`Foto ${n + 1} ${nombre}`} imageStyle={styles.miniatura} galeria={fotos.map(x => x.uri)} />)}
      </View>
    </View> : null}
  </>;
}

function ContenidoCaja({ d, onAbrir }: { d: Extract<Detalle, { tipo: "caja" }>; onAbrir?: () => void }) {
  const Icono = d.esEdificio ? Building2 : Box;
  return <>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Icono size={16} color="#6B7280" />
      <Text style={styles.sub}>{d.tipoCaja ?? (d.esEdificio ? "Edificio" : "Contenedor")}</Text>
    </View>
    {onAbrir ? <TouchableOpacity onPress={onAbrir} accessibilityRole="button" style={styles.boton} testID="detalle-abrir">
      <Box size={16} color="#1D4ED8" /><Text style={styles.botonTexto}>Abrir contenedor</Text>
    </TouchableOpacity> : null}
    {"inventoryNumber" in d.caja && d.caja.inventoryNumber ? <Text style={styles.linea} selectable><Text style={{ fontWeight: "700" }}>Inventario:</Text> {d.caja.inventoryNumber}</Text> : null}
    <Notas notas={"observations" in d.caja && d.caja.observations?.trim() ? [["Observaciones", d.caja.observations]] : []}
      fotos={"photos" in d.caja ? d.caja.photos : undefined} nombre={`de ${d.caja.name}`} />
    <View style={styles.caja}>
      <Text style={styles.seccion}>Dentro ({d.dentro.length})</Text>
      {d.dentro.length ? d.dentro.map((n, i) => <Text key={i} style={styles.linea}>• {n}</Text>)
        : <Text style={styles.linea}>Está vacío.</Text>}
    </View>
  </>;
}

const styles = StyleSheet.create({
  fondo: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "flex-end", alignItems: "center" },
  hoja: { width: "100%", maxWidth: 520, maxHeight: "85%", backgroundColor: "#F9FAFB", borderTopLeftRadius: 16, borderTopRightRadius: 16, overflow: "hidden" },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  titulo: { flex: 1, fontSize: 16, fontWeight: "800", color: "#111827" },
  cerrar: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  panel: { width: 400, maxWidth: "42%", backgroundColor: HOJA.fondo, borderLeftWidth: 1, borderLeftColor: HOJA.borde, minHeight: 0 },
  flotante: { position: "absolute", top: 8, right: 8, bottom: 8, maxWidth: "70%", borderWidth: 1, borderColor: HOJA.borde, borderRadius: HOJA.radio, overflow: "hidden", zIndex: 30,
    shadowColor: "#0F172A", shadowOpacity: 0.16, shadowRadius: 18, shadowOffset: { width: 0, height: 6 }, elevation: 8 },
  encabezadoPanel: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 16, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: HOJA.borde },
  cerrarPanel: { width: 34, height: 34, borderRadius: 8, alignItems: "center", justifyContent: "center", cursor: "pointer" } as any,
  cerrarActivo: { backgroundColor: HOJA.gris },
  miniatura: { width: 96, height: 96, borderRadius: 8, backgroundColor: "#fff" },
  foto: { width: "100%", height: 160, borderRadius: 10, backgroundColor: "#fff" },
  sub: { color: "#6B7280", fontSize: 13 },
  caja: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 12, gap: 6 },
  seccion: { fontWeight: "800", color: "#111827" },
  linea: { color: "#374151", fontSize: 13 },
  advertencia: { color: "#92400E", backgroundColor: "#FEF3C7", padding: 8, borderRadius: 6, fontSize: 12 },
  boton: { minHeight: 44, borderRadius: 8, alignItems: "center", justifyContent: "center", flexDirection: "row", gap: 6, borderWidth: 1, borderColor: "#BFDBFE", backgroundColor: "#EFF6FF" },
  botonTexto: { color: "#1D4ED8", fontWeight: "700" },
  enlace: { flexDirection: "row", alignItems: "center", gap: 6 },
  chip: { borderWidth: 1.5, borderRadius: 999, paddingHorizontal: 10, minHeight: 32, justifyContent: "center" },
  meta: { color: "#6B7280", fontSize: 11 },
  entrada: { minHeight: 38, borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 6, paddingHorizontal: 8, fontSize: 13, backgroundColor: "#FFFFFF" },
  filaPuerto: { minHeight: 32, justifyContent: "center", borderRadius: 6 },
  fuente: { color: "#1D4ED8", fontSize: 12, flex: 1 },
});
