// Propuestas de cambio a un nodo compartido. El técnico edita una copia (un
// nodo suyo marcado como propuesta) y la manda con fotos de cómo quedó; un
// validador ve qué cambió, con las fotos, y la aprueba (nueva versión) o la
// rechaza con un motivo.
import React, { useCallback, useEffect, useState } from "react";
import { ActivityIndicator, Modal, ScrollView, StyleSheet, Text, TextInput, TouchableOpacity, View } from "react-native";
import { Columns2, GitPullRequestArrow, X } from "lucide-react-native";
import { compararNodos, esquemaNodo, fusionarNodos, type CambioNodo, type ComparacionNodo, type EsquemaNodo, type NombresComparacion } from "@compuzells/core";
import PhotoPicker from "../topology-app/components/PhotoPicker";
import ImagePreview from "../topology-app/components/ImagePreview";
import { useCatalogStore } from "../topology-app/store/catalogStore";
import type { Photo } from "../topology-app/types";
import { confirmar } from "../lib/confirm";
import {
  aprobarPropuesta, leerCompartido, leerFoto, leerPropuesta, leerVersionCompartida, listarPropuestas, mandarPropuesta, rechazarPropuesta, retirarPropuesta,
  type PropuestaResumen,
} from "./api";
import { catalogoBeta } from "./catalogo";
import type { PropuestaLocal } from "./nodos";
import { instantanea } from "./sesion";
import { encolarPropuesta } from "./pendientes";
import { DiagramasLadoALado, LeyendaComparacion, type Seleccion } from "./DiagramaComparado";
import { LienzosComparados } from "./LienzoComparado";

const MAXIMO_FOTOS = 4;

/** Nombres legibles para la lista de cambios: modelos del catálogo y listas de la pestaña. */
export function nombresCatalogo(): NombresComparacion {
  const c = useCatalogStore.getState();
  const de = (lista: { id: string; label: string }[]) => (id: string) => lista.find(e => e.id === id)?.label;
  return {
    modelo: id => catalogoBeta.deviceModels[id]?.name ?? catalogoBeta.fichas[id]?.modelo,
    tipoCable: de(c.cableTypes), tipoContenedor: de(c.containerTypes), protocolo: de(c.protocols),
  };
}

/** Para las cajas del esquema: marca y modelo corto ("MikroTik hEX S RB760iGS") en vez de la descripción larga. */
function nombresCortos(): NombresComparacion {
  const n = nombresCatalogo();
  return { ...n, modelo: id => {
    const f = catalogoBeta.fichas[id], m = catalogoBeta.deviceModels[id];
    const largo = f ? [f.marca, f.modelo].filter(Boolean).join(" ") : m ? [m.brand, m.model].filter(Boolean).join(" ") || m.name : undefined;
    // en la caja caben ~23 letras: si la marca no deja ver el modelo, va solo el modelo
    return largo && largo.length > 23 ? (f?.modelo || m?.model || largo) : largo;
  } };
}
const ANCHO_ESQUEMA = 760;

export const cambiosEntre = (antes: string, despues: string): CambioNodo[] => compararNodos(antes, despues, nombresCatalogo()).cambios;

const COLOR: Record<CambioNodo["tipo"], string> = {
  agregado: "#15803D", quitado: "#B91C1C", reemplazado: "#B45309", movido: "#1D4ED8", reconectado: "#1D4ED8",
  cambiado: "#374151", marcado: "#B91C1C", desmarcado: "#15803D",
};

export function ListaCambios({ cambios, max = 60, seleccion, onElegir }: {
  cambios: CambioNodo[]; max?: number; seleccion?: Seleccion; onElegir?: (s: Seleccion) => void;
}) {
  if (!cambios.length) return <Text style={styles.meta}>No hay cambios respecto a la versión de la que partió.</Text>;
  return <View style={{ gap: 4 }} testID="lista-cambios">
    {cambios.slice(0, max).map((c, i) => {
      const clave = `${c.pieza}:${c.id}`;
      const linea = <Text style={styles.linea}>
        <Text style={{ color: COLOR[c.tipo], fontWeight: "800" }}>{c.tipo === "agregado" ? "+ " : c.tipo === "quitado" ? "− " : "• "}</Text>{c.texto}
      </Text>;
      if (!onElegir || c.pieza === "diagrama") return <View key={i}>{linea}</View>;
      return <TouchableOpacity key={i} onPress={() => onElegir(seleccion === clave ? null : clave)} accessibilityRole="button"
        accessibilityHint="Marca la pieza en los dos diagramas" style={[styles.lineaToque, seleccion === clave && styles.lineaElegida]}>{linea}</TouchableOpacity>;
    })}
    {cambios.length > max ? <Text style={styles.meta}>Y {cambios.length - max} cambios más.</Text> : null}
  </View>;
}

function Foto({ id, n, grande = false }: { id: string; n: number; grande?: boolean }) {
  const [uri, setUri] = useState<string | null | undefined>(undefined);
  useEffect(() => { let vivo = true; void leerFoto(id).then(u => { if (vivo) setUri(u); }); return () => { vivo = false; }; }, [id]);
  const estilo = grande ? styles.fotoGrande : styles.miniatura;
  if (uri === undefined) return <View style={[estilo, styles.centro]}><ActivityIndicator color="#6B7280" /></View>;
  if (!uri) return <View style={[estilo, styles.centro]}><Text style={styles.meta}>Sin foto</Text></View>;
  return <ImagePreview uri={uri} accessibilityLabel={`Foto ${n + 1} del cambio`} imageStyle={estilo} compact={!grande} testID={`foto-cambio-${n}`} />;
}

const fecha = (iso: string) => {
  const d = new Date(iso);
  return Number.isNaN(d.getTime()) ? "" : d.toLocaleDateString("es-MX", { day: "numeric", month: "short", year: "numeric" });
};

/** Enviar a revisión la copia abierta: qué cambió, una descripción y fotos de cómo quedó. */
export function FormPropuesta({ visible, propuesta, borradorId, onCerrar, onEnviada }: {
  /** onEnviada(null): sin internet, quedó en la cola y se manda sola al volver la red. */
  visible: boolean; propuesta: PropuestaLocal; borradorId: string; onCerrar: () => void; onEnviada: (id: string | null) => void;
}) {
  const [cambios, setCambios] = useState<CambioNodo[] | null>(null);
  const [texto, setTexto] = useState("");
  const [fotos, setFotos] = useState<Photo[]>([]);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!visible) return;
    setCambios(null); setError(null); setEnviando(false); setTexto(""); setFotos([]);
    void leerVersionCompartida(propuesta.nodoId, propuesta.base).then(r => {
      if (!r.ok) { setError(r.mensaje); setCambios([]); return; }
      setCambios(cambiosEntre(r.datos.version.datos, JSON.stringify(instantanea())));
    });
  }, [visible, propuesta.nodoId, propuesta.base]);

  const falta = cambios === null ? "Revisando qué cambió…" : cambios.length === 0 ? "Todavía no cambiaste nada." :
    texto.trim().length < 3 ? "Describe qué cambiaste y por qué." : fotos.length === 0 ? "Agrega al menos una foto de cómo quedó." :
    fotos.length > MAXIMO_FOTOS ? `Máximo ${MAXIMO_FOTOS} fotos.` : null;

  const enviar = async () => {
    if (falta || enviando) return;
    setEnviando(true); setError(null);
    const cuerpo = { base: propuesta.base, datos: JSON.stringify(instantanea()), texto: texto.trim(), fotos: fotos.map(f => f.uri) };
    const r = await mandarPropuesta(propuesta.nodoId, cuerpo);
    if (!r.ok && r.sinRed) {
      const guardada = await encolarPropuesta(propuesta.nodoId, propuesta.nombre, borradorId, cuerpo);
      setEnviando(false);
      if (guardada) onEnviada(null); else setError("No hay internet y este navegador no permite guardarla para después. Intenta cuando tengas señal.");
      return;
    }
    setEnviando(false);
    if (r.ok) onEnviada(r.datos.id); else setError(r.mensaje);
  };

  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    <View style={styles.fondo}>
      <View style={styles.hoja} testID="form-propuesta">
        <View style={styles.encabezado}>
          <Text style={styles.titulo} numberOfLines={2}>Solicitud de cambio · {propuesta.nombre}</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cancelar" style={styles.cerrar} testID="form-propuesta-cerrar"><X size={18} color="#374151" /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">
          <Text style={styles.meta}>Un validador revisa tu cambio con estas fotos. Si lo aprueba, todos verán la versión nueva con tu nombre.</Text>
          <View style={styles.caja}>
            <Text style={styles.seccion}>Qué cambia respecto a la versión {propuesta.base}{cambios ? ` (${cambios.length})` : ""}</Text>
            {cambios === null ? <ActivityIndicator color="#6B7280" /> : <ListaCambios cambios={cambios} />}
          </View>
          <TextInput value={texto} onChangeText={setTexto} multiline maxLength={2000} placeholder="¿Qué cambiaste y por qué? (p. ej. se cambió el switch dañado por uno nuevo)"
            style={styles.entrada} accessibilityLabel="Descripción del cambio" testID="form-propuesta-texto" />
          <PhotoPicker label={`Fotos de cómo quedó (al menos 1, máximo ${MAXIMO_FOTOS})`} photos={fotos} onChange={setFotos} subirAlLienzo={false} />
          {error ? <Text style={styles.error}>{error}</Text> : null}
          <TouchableOpacity onPress={() => void enviar()} disabled={!!falta || enviando} accessibilityRole="button" accessibilityState={{ disabled: !!falta || enviando }}
            style={[styles.principal, (falta || enviando) && { opacity: 0.5 }]} testID="form-propuesta-enviar">
            {enviando ? <ActivityIndicator color="#fff" /> : <GitPullRequestArrow size={16} color="#fff" />}
            <Text style={{ color: "#fff", fontWeight: "800" }}>{enviando ? "Mandando…" : "Mandar solicitud de cambio"}</Text>
          </TouchableOpacity>
          {falta ? <Text style={styles.meta}>{falta}</Text> : <Text style={styles.meta}>Si no hay internet, se guarda y se manda sola al volver la señal.</Text>}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

/** Propuestas del nodo compartido abierto: las mías y, para un validador, las pendientes. */
export function usePropuestas(nodo: string | null) {
  const [propuestas, setPropuestas] = useState<PropuestaResumen[]>([]);
  const [error, setError] = useState<string | null>(null);
  const recargar = useCallback(async () => {
    if (!nodo) { setPropuestas([]); setError(null); return; }
    const r = await listarPropuestas(nodo);
    if (r.ok) { setPropuestas(r.datos.propuestas); setError(null); } else setError(r.mensaje);
  }, [nodo]);
  useEffect(() => { void recargar(); }, [recargar]);
  return { propuestas, error, recargar, pendientes: propuestas.filter(p => p.estado === "pendiente").length };
}
export type Propuestas = ReturnType<typeof usePropuestas>;

const ESTADO: Record<PropuestaResumen["estado"], { texto: string; color: string; fondo: string }> = {
  pendiente: { texto: "Pendiente", color: "#92400E", fondo: "#FEF3C7" },
  aprobada: { texto: "Aprobada", color: "#166534", fondo: "#DCFCE7" },
  rechazada: { texto: "Rechazada", color: "#991B1B", fondo: "#FEE2E2" },
  retirada: { texto: "Retirada", color: "#374151", fondo: "#F3F4F6" },
};

type Accion = () => Promise<{ ok: boolean; mensaje?: string; datos?: unknown }>;

/** Aprobar o rechazar (con motivo) una solicitud; y retirar la propia. */
function AccionesRevision({ nodo, p, onCambio }: { nodo: string; p: PropuestaResumen; onCambio: (aprobada?: number) => void }) {
  const [rechazo, setRechazo] = useState<string | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const accion = async (hacer: Accion, aprobada = false) => {
    setOcupado(true); setError(null);
    const r = await hacer();
    setOcupado(false);
    if (!r.ok) { setError(r.mensaje ?? "No se pudo completar."); return; }
    onCambio(aprobada ? (r.datos as { version: number }).version : undefined);
  };
  if (p.estado !== "pendiente") return null;
  return <View style={{ gap: 8 }}>
    {error ? <Text style={styles.error}>{error}</Text> : null}
    {p.puedeRevisar && rechazo === null ? <View style={{ flexDirection: "row", gap: 8 }}>
      <TouchableOpacity disabled={ocupado} onPress={() => { if (confirmar(`¿Aprobar el cambio de ${p.autorNombre}? Todos verán la versión nueva.`)) void accion(() => aprobarPropuesta(nodo, p.id), true); }}
        accessibilityRole="button" style={[styles.principal, { flex: 1 }, ocupado && { opacity: 0.5 }]} testID={`propuesta-aprobar-${p.id}`}>
        <Text style={{ color: "#fff", fontWeight: "800" }}>Aprobar</Text>
      </TouchableOpacity>
      <TouchableOpacity disabled={ocupado} onPress={() => setRechazo("")} accessibilityRole="button" style={[styles.secundario, { flex: 1 }]} testID={`propuesta-rechazar-${p.id}`}>
        <Text style={{ color: "#991B1B", fontWeight: "800" }}>Rechazar</Text>
      </TouchableOpacity>
    </View> : null}
    {rechazo !== null ? <View style={{ gap: 8 }}>
      <TextInput value={rechazo} onChangeText={setRechazo} placeholder="¿Por qué se rechaza? El técnico lo verá." multiline maxLength={1000} style={styles.entrada}
        accessibilityLabel="Motivo del rechazo" testID={`propuesta-motivo-${p.id}`} />
      <View style={{ flexDirection: "row", gap: 8 }}>
        <TouchableOpacity onPress={() => setRechazo(null)} accessibilityRole="button" style={[styles.secundario, { flex: 1, borderColor: "#D1D5DB" }]}>
          <Text style={{ color: "#374151", fontWeight: "700" }}>Cancelar</Text>
        </TouchableOpacity>
        <TouchableOpacity disabled={ocupado || rechazo.trim().length < 3} onPress={() => void accion(() => rechazarPropuesta(nodo, p.id, rechazo.trim()))}
          accessibilityRole="button" style={[styles.principal, { flex: 1, backgroundColor: "#B91C1C" }, (ocupado || rechazo.trim().length < 3) && { opacity: 0.5 }]} testID={`propuesta-confirmar-rechazo-${p.id}`}>
          <Text style={{ color: "#fff", fontWeight: "800" }}>Rechazar</Text>
        </TouchableOpacity>
      </View>
    </View> : null}
    {p.mia && !p.puedeRevisar ? <TouchableOpacity disabled={ocupado}
      onPress={() => { if (confirmar("¿Retirar tu propuesta? Ya no la revisarán.")) void accion(() => retirarPropuesta(nodo, p.id)); }}
      accessibilityRole="button" style={[styles.secundario, { borderColor: "#D1D5DB" }]} testID={`propuesta-retirar-${p.id}`}>
      <Text style={{ color: "#374151", fontWeight: "700" }}>Retirar</Text>
    </TouchableOpacity> : null}
  </View>;
}

export interface Comparacion {
  antes: EsquemaNodo; despues: EsquemaNodo; etiquetaAntes: string; etiquetaDespues: string;
  marcas: ComparacionNodo["marcas"]; cambios: CambioNodo[]; conflictos: string[]; aviso: string | null;
  /** Los datos de cada lado, para dibujarlos con los modelos 2D del lienzo. */
  datosAntes: string; datosDespues: string;
}

/** Arma lo que se dibuja: los dos esquemas, las marcas y la lista de cambios. */
export function armarComparacion(antes: string, despues: string, etiquetaAntes: string, etiquetaDespues: string,
  extra: { conflictos?: string[]; aviso?: string | null } = {}): Comparacion {
  const c = compararNodos(antes, despues, nombresCatalogo());
  const cortos = nombresCortos();
  return {
    antes: esquemaNodo(antes, cortos, { ancho: ANCHO_ESQUEMA }), despues: esquemaNodo(despues, cortos, { ancho: ANCHO_ESQUEMA }),
    etiquetaAntes, etiquetaDespues, marcas: c.marcas, cambios: c.cambios, datosAntes: antes, datosDespues: despues, conflictos: extra.conflictos ?? [], aviso: extra.aviso ?? null,
  };
}

/**
 * La versión actual contra cómo quedaría con `datos` (hechos sobre la versión
 * `base`). Si el nodo avanzó desde la base, a la derecha va la fusión y se
 * dicen las piezas que chocan (así no se puede publicar ni aprobar).
 */
export async function compararConActual(nodo: string, base: number, datos: string, etiquetaDespues: string, quien: string): Promise<Comparacion | string> {
  const actual = await leerCompartido(nodo);
  if (!actual.ok) return actual.mensaje;
  const va = actual.datos.version.numero;
  if (va === base) return armarComparacion(actual.datos.version.datos, datos, `Actual · versión ${va}`, etiquetaDespues);
  const b = await leerVersionCompartida(nodo, base);
  if (!b.ok) return b.mensaje;
  const f = fusionarNodos(b.datos.version.datos, datos, actual.datos.version.datos, nombresCortos());
  return armarComparacion(actual.datos.version.datos, JSON.stringify(f.nodo), `Actual · versión ${va}`, etiquetaDespues, {
    conflictos: f.conflictos,
    aviso: `${quien} sobre la versión ${base} y hoy el nodo va en la ${va}. A la derecha ves cómo quedaría al juntarlo con lo que ya se publicó.`,
  });
}

/**
 * Lo que ve quien revisa. Pendiente: la versión actual contra cómo quedaría al
 * aprobar (si hubo versiones después de la base, ya con los cambios juntados).
 * Ya revisada: la versión de la que partió contra lo que se mandó.
 */
async function compararPropuesta(nodo: string, p: PropuestaResumen): Promise<Comparacion | string> {
  const prop = await leerPropuesta(nodo, p.id);
  if (!prop.ok) return prop.mensaje;
  if (p.estado === "pendiente") return compararConActual(nodo, p.base, prop.datos.propuesta.datos, "Con el cambio (como quedaría)", "Se mandó");
  const base = await leerVersionCompartida(nodo, p.base);
  if (!base.ok) return base.mensaje;
  return armarComparacion(base.datos.version.datos, prop.datos.propuesta.datos, `Versión ${p.base} (de la que partió)`, "Lo que se mandó");
}

/** Los dos diagramas con los cambios resaltados y la lista, que se filtra al tocar una pieza. */
export function CuerpoComparacion({ comp, conflictosTexto }: { comp: Comparacion; conflictosTexto: string }) {
  const [seleccion, setSeleccion] = useState<Seleccion>(null);
  // los mismos modelos 2D del lienzo; el esquema de cajas queda como vista rápida
  const [vista, setVista] = useState<"lienzo" | "esquema">("lienzo");
  const lista = seleccion ? comp.cambios.filter(c => `${c.pieza}:${c.id}` === seleccion) : comp.cambios;
  return <>
    {comp.aviso ? <Text style={styles.avisoAmbar}>{comp.aviso}</Text> : null}
    {comp.conflictos.length ? <Text style={[styles.avisoAmbar, { backgroundColor: "#FEE2E2", color: "#7F1D1D" }]} testID="revision-conflictos">
      {conflictosTexto} {comp.conflictos.join(", ")}.
    </Text> : null}
    <View style={styles.vistas} accessibilityRole="tablist">
      {([["lienzo", "Modelos 2D"], ["esquema", "Esquema"]] as const).map(([v, texto]) => <TouchableOpacity key={v} onPress={() => setVista(v)}
        accessibilityRole="tab" accessibilityState={{ selected: vista === v }} testID={`comparar-vista-${v}`} style={[styles.vista, vista === v && styles.vistaActiva]}>
        <Text style={[styles.vistaTexto, vista === v && { color: "#1D4ED8" }]}>{texto}</Text>
      </TouchableOpacity>)}
    </View>
    {vista === "lienzo" ? <>
      <LeyendaComparacion lienzo />
      <LienzosComparados antes={comp.datosAntes} despues={comp.datosDespues} etiquetaAntes={comp.etiquetaAntes} etiquetaDespues={comp.etiquetaDespues} marcas={comp.marcas} />
    </> : <DiagramasLadoALado antes={comp.antes} despues={comp.despues} etiquetaAntes={comp.etiquetaAntes} etiquetaDespues={comp.etiquetaDespues}
      marcas={comp.marcas} seleccion={seleccion} onElegir={setSeleccion} />}
    <View style={styles.caja}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
        <Text style={[styles.seccion, { flex: 1 }]}>{seleccion ? `Cambios de la pieza elegida (${lista.length})` : `Qué cambia (${comp.cambios.length})`}</Text>
        {seleccion ? <TouchableOpacity onPress={() => setSeleccion(null)} accessibilityRole="button" style={styles.enlace} testID="revision-ver-todos">
          <Text style={{ color: "#1D4ED8", fontWeight: "700" }}>Ver todos</Text>
        </TouchableOpacity> : null}
      </View>
      {seleccion && !lista.length ? <Text style={styles.meta}>Esta pieza no cambió.</Text> :
        <ListaCambios cambios={lista} max={200} seleccion={seleccion} onElegir={setSeleccion} />}
    </View>
  </>;
}

/** Hoja grande para comparar: encabezado, contenido y un pie fijo con las acciones. */
export function HojaComparacion({ visible, titulo, onCerrar, children, pie, testID }: {
  visible: boolean; titulo: string; onCerrar: () => void; children: React.ReactNode; pie?: React.ReactNode; testID: string;
}) {
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    <View style={styles.fondo}>
      <View style={[styles.hoja, styles.hojaAncha]} testID={testID}>
        <View style={styles.encabezado}>
          <Text style={styles.titulo} numberOfLines={1}>{titulo}</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar} testID={`${testID}-cerrar`}><X size={18} color="#374151" /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 12 }} keyboardShouldPersistTaps="handled">{children}</ScrollView>
        {pie ? <View style={styles.pie}>{pie}</View> : null}
      </View>
    </View>
  </Modal>;
}

/** Pantalla de revisión: descripción y fotos, los dos diagramas con los cambios resaltados y la lista. */
function RevisionPropuesta({ visible, nodo, nombre, p, onCerrar, onCambio }: {
  visible: boolean; nodo: string; nombre: string; p: PropuestaResumen; onCerrar: () => void; onCambio: (aprobada?: number) => void;
}) {
  const [comp, setComp] = useState<Comparacion | string | null>(null);
  useEffect(() => {
    if (!visible) return;
    let vivo = true;
    setComp(null);
    void compararPropuesta(nodo, p).then(r => { if (vivo) setComp(r); });
    return () => { vivo = false; };
  }, [visible, nodo, p.id, p.estado]);
  const e = ESTADO[p.estado];
  return <HojaComparacion visible={visible} titulo={`Revisar cambio · ${nombre}`} onCerrar={onCerrar} testID="revision-propuesta"
    pie={p.estado === "pendiente" && (p.puedeRevisar || p.mia) ? <AccionesRevision nodo={nodo} p={p} onCambio={onCambio} /> : undefined}>
    <View style={styles.tarjeta}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
        <Text style={[styles.etiqueta, { color: e.color, backgroundColor: e.fondo }]}>{e.texto}</Text>
        <Text style={[styles.meta, { flex: 1 }]} numberOfLines={1}>{p.autorNombre} · {fecha(p.fecha)} · sobre v{p.base}</Text>
      </View>
      <Text style={styles.seccion}>Descripción del cambio</Text>
      <Text style={[styles.texto, { fontSize: 14 }]} selectable testID="revision-descripcion">{p.texto}</Text>
      {p.fotos.length ? <>
        <Text style={styles.seccion}>Fotos de cómo quedó</Text>
        <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 8 }}>{p.fotos.map((f, n) => <Foto key={f} id={f} n={n} grande />)}</View>
      </> : <Text style={styles.meta}>Sin fotos.</Text>}
      {p.estado === "rechazada" && p.motivo ? <Text style={[styles.meta, { color: "#991B1B" }]}>Motivo del rechazo: {p.motivo}{p.revisadoNombre ? ` (${p.revisadoNombre})` : ""}</Text> : null}
    </View>
    {comp === null ? <ActivityIndicator color="#6B7280" /> : typeof comp === "string" ? <Text style={styles.error}>{comp}</Text> :
      <CuerpoComparacion comp={comp} conflictosTexto="Estas piezas también cambiaron en la versión actual, así que no se puede aprobar; recházala para que el técnico la rehaga sobre la versión actual:" />}
  </HojaComparacion>;
}

function TarjetaPropuesta({ nodo, nombre, p, onCambio }: { nodo: string; nombre: string; p: PropuestaResumen; onCambio: (aprobada?: number) => void }) {
  const [revisar, setRevisar] = useState(false);
  const e = ESTADO[p.estado];
  return <View style={styles.tarjeta} testID={`propuesta-${p.id}`}>
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Text style={[styles.etiqueta, { color: e.color, backgroundColor: e.fondo }]}>{e.texto}</Text>
      <Text style={[styles.meta, { flex: 1 }]} numberOfLines={1}>{p.autorNombre} · {fecha(p.fecha)} · sobre v{p.base}</Text>
    </View>
    <Text style={styles.texto} selectable>{p.texto}</Text>
    <Text style={styles.meta}>{p.resumen}{p.versionCreada ? ` · es la versión ${p.versionCreada}` : ""}</Text>
    {p.estado === "rechazada" && p.motivo ? <Text style={[styles.meta, { color: "#991B1B" }]}>Motivo: {p.motivo}{p.revisadoNombre ? ` (${p.revisadoNombre})` : ""}</Text> : null}
    {p.fotos.length ? <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>{p.fotos.map((f, n) => <Foto key={f} id={f} n={n} />)}</View> : null}
    <TouchableOpacity onPress={() => setRevisar(true)} accessibilityRole="button" style={[styles.principal, { backgroundColor: "#1D4ED8" }]} testID={`propuesta-ver-${p.id}`}>
      <Columns2 size={16} color="#fff" />
      <Text style={{ color: "#fff", fontWeight: "800" }}>{p.puedeRevisar && p.estado === "pendiente" ? "Revisar: comparar diagramas" : "Ver diagramas antes y después"}</Text>
    </TouchableOpacity>
    <AccionesRevision nodo={nodo} p={p} onCambio={onCambio} />
    <RevisionPropuesta visible={revisar} nodo={nodo} nombre={nombre} p={p} onCerrar={() => setRevisar(false)} onCambio={v => { setRevisar(false); onCambio(v); }} />
  </View>;
}

/** Cambios del nodo compartido: proponer uno y revisar los que están pendientes. */
export function PanelPropuestas({ visible, nodo, nombre, version, validador, propuestas, onProponer, onAprobada, onCerrar }: {
  visible: boolean; nodo: string; nombre: string; version: number; validador: boolean; propuestas: Propuestas;
  onProponer: () => void; onAprobada: (version: number) => void; onCerrar: () => void;
}) {
  useEffect(() => { if (visible) void propuestas.recargar(); }, [visible]);
  const lista = propuestas.propuestas;
  return <Modal visible={visible} transparent animationType="fade" onRequestClose={onCerrar}>
    <View style={styles.fondo}>
      <View style={styles.hoja} testID="panel-propuestas">
        <View style={styles.encabezado}>
          <Text style={styles.titulo} numberOfLines={1}>Cambios · {nombre} · v{version}</Text>
          <TouchableOpacity onPress={onCerrar} accessibilityRole="button" accessibilityLabel="Cerrar" style={styles.cerrar} testID="panel-propuestas-cerrar"><X size={18} color="#374151" /></TouchableOpacity>
        </View>
        <ScrollView contentContainerStyle={{ padding: 14, gap: 10 }}>
          <Text style={styles.meta}>¿Cambiaste algo en sitio? Toca Editar, haz el cambio en el diagrama y manda la solicitud con fotos. Un validador la revisa y, si la aprueba, todos ven la versión nueva.</Text>
          <TouchableOpacity onPress={onProponer} accessibilityRole="button" style={styles.principal} testID="panel-propuestas-proponer">
            <GitPullRequestArrow size={16} color="#fff" /><Text style={{ color: "#fff", fontWeight: "800" }}>Editar el diagrama</Text>
          </TouchableOpacity>
          {propuestas.error ? <Text style={styles.error}>{propuestas.error}</Text> : null}
          <Text style={styles.seccion}>{validador ? "Por revisar y tus propuestas" : "Tus propuestas"}</Text>
          {!propuestas.error && lista.length === 0 ? <Text style={styles.meta}>{validador ? "No hay cambios por revisar." : "No has mandado cambios a este nodo."}</Text> : null}
          {lista.map(p => <TarjetaPropuesta key={p.id} nodo={nodo} nombre={nombre} p={p} onCambio={v => { void propuestas.recargar(); if (v) onAprobada(v); }} />)}
        </ScrollView>
      </View>
    </View>
  </Modal>;
}

const styles = StyleSheet.create({
  vistas: { flexDirection: "row", alignSelf: "flex-start", padding: 3, gap: 3, borderRadius: 10, backgroundColor: "#F3F4F6" },
  vista: { minHeight: 36, paddingHorizontal: 14, borderRadius: 8, alignItems: "center", justifyContent: "center" },
  vistaActiva: { backgroundColor: "#fff", borderWidth: 1, borderColor: "#BFDBFE" },
  vistaTexto: { fontWeight: "700", color: "#4B5563" },
  fondo: { flex: 1, backgroundColor: "rgba(17,24,39,0.45)", justifyContent: "center", alignItems: "center", padding: 12 },
  hoja: { width: "100%", maxWidth: 560, maxHeight: "92%", backgroundColor: "#F9FAFB", borderRadius: 14, overflow: "hidden" },
  encabezado: { flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: 14, paddingVertical: 10, backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" },
  titulo: { flex: 1, fontSize: 16, fontWeight: "800", color: "#111827" },
  cerrar: { width: 40, height: 40, alignItems: "center", justifyContent: "center" },
  caja: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 10, gap: 6 },
  tarjeta: { backgroundColor: "#fff", borderRadius: 10, borderWidth: 1, borderColor: "#E5E7EB", padding: 10, gap: 8 },
  seccion: { fontWeight: "800", color: "#111827" },
  etiqueta: { fontSize: 11, fontWeight: "800", paddingHorizontal: 8, paddingVertical: 2, borderRadius: 999, overflow: "hidden" },
  texto: { color: "#1F2937", fontSize: 13 },
  linea: { color: "#374151", fontSize: 13 },
  meta: { color: "#6B7280", fontSize: 12 },
  miniatura: { width: 84, height: 84, borderRadius: 8, backgroundColor: "#F3F4F6" },
  centro: { alignItems: "center", justifyContent: "center" },
  enlace: { flexDirection: "row", alignItems: "center", gap: 4, minHeight: 32 },
  entrada: { minHeight: 72, borderWidth: 1, borderColor: "#D1D5DB", borderRadius: 8, padding: 10, backgroundColor: "#fff", textAlignVertical: "top" },
  principal: { minHeight: 44, borderRadius: 10, backgroundColor: "#115E59", flexDirection: "row", gap: 8, alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  secundario: { minHeight: 44, borderRadius: 10, borderWidth: 1.5, borderColor: "#FCA5A5", alignItems: "center", justifyContent: "center", paddingHorizontal: 12 },
  error: { color: "#B91C1C", fontSize: 13 },
  hojaAncha: { maxWidth: 1500, height: "96%", maxHeight: "96%" },
  fotoGrande: { width: 180, height: 180, borderRadius: 10, backgroundColor: "#F3F4F6" },
  avisoAmbar: { color: "#78350F", backgroundColor: "#FEF3C7", borderRadius: 8, padding: 10, fontSize: 13 },
  pie: { padding: 12, borderTopWidth: 1, borderTopColor: "#E5E7EB", backgroundColor: "#fff" },
  lineaToque: { borderRadius: 6, paddingHorizontal: 4, paddingVertical: 2 },
  lineaElegida: { backgroundColor: "#DBEAFE" },
});
