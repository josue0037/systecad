import React, { useCallback, useEffect, useRef, useState } from "react";
import { ScrollView, Text, TouchableOpacity, View, useWindowDimensions } from "react-native";
import { BookOpen, ChevronLeft, CircleHelp, Eraser, FolderOpen, Lightbulb, LocateFixed, LogOut, MapPin, GitPullRequestArrow, MessageSquare, MessageSquareWarning, Ruler, Share2, Sparkles, Undo2, Users, Pencil, Trash2, History, ShieldCheck } from "lucide-react-native";import AvisosDiagrama, { type AvisoAgrupado } from "../topology-app/components/AvisosDiagrama";
import CanvasScreen from "../topology-app/screens/CanvasScreen";
import { useCatalogStore } from "../topology-app/store/catalogStore";
import { useDataStore } from "../topology-app/store/dataStore";
import { useHistorial } from "../topology-app/store/historial";
import { useUiStore } from "../topology-app/store/uiStore";
import type { ID } from "../topology-app/types";
import { calcularAvisos, textoGuiaPoe } from "../topology-app/utils/avisos";
import { confirmar } from "../lib/confirm";
import { VERSION, compartirNodo, leerCompartido, pedirUsuario, salir, type Usuario } from "./api";
import { catalogoBeta } from "./catalogo";
import CatalogoBeta from "./CatalogoBeta";
import FeedbackBeta from "./FeedbackBeta";
import { MAXIMO_ARCHIVO, abrirCompartido, viendoCompartido, type CompartidoAbierto, abrirEjemplo, abrirNodo, almacenNodos, cambiandoLienzo, cerrarEjemplo, escribirSesion, exportarLienzo, guardarNodoAbierto, importarComoNodo, importarLienzo,
  iniciarSesion, limpiarSesion, nodoAbiertoId, textoDeNodo, viendoEjemplo, volverAPractica, crearPropuestaLocal, propuestaDeNodo, marcarPropuestaEnviada, borradorDe, borrarNodo } from "./sesion";
import { nombreArchivo, pedirGuardadoPersistente, type PropuestaLocal } from "./nodos";
import { FormPropuesta, PanelPropuestas, usePropuestas } from "./PropuestasNodo";
import { FormPublicar, PanelHistorial } from "./HistorialNodo";
import MisNodos from "./MisNodos";
import BarraLateral from "./BarraLateral";
import ArchivoLienzo from "./ArchivoLienzo";
import TutorialBeta from "./TutorialBeta";
import AvisoResponsabilidad from "./AvisoResponsabilidad";
import EscalaReal from "./EscalaReal";
import MenuMas from "./MenuMas";
import { colorBoton, estiloBoton, textoBoton } from "./tema";
import BarraInferior from "./BarraInferior";
import { BotonReportes, PanelReportes, ReportesDeObjetivo, useReportes } from "./ReportesNodo";
import NovedadesBeta from "./NovedadesBeta";
import AvisoVersion from "./AvisoVersion";
import { ACTUAL, sinLeer, useActualizacion } from "./novedades";
import { useTopologiaCompartida } from "./useTopologiaCompartida";
import { useBotonAtras } from "./atras";
import { hayRed, quitarDeCola, registrarCopiaApp, useCola, useConexion } from "./sinConexion";
import { descartarEnvio, enviarPendientes, mandarEnvio, rehacerSobreActual } from "./pendientes";
import { textoCambio, type EnvioPendiente } from "./cola";
import PanelPendientes, { BotonesCambio, type AccionesPendiente } from "./PanelPendientes";
import { FormReporte } from "./ReportesNodo";
import { CloudOff } from "lucide-react-native";

type Pestana = "lienzo" | "escala" | "nodos" | "catalogo" | "feedback";
/** Dónde está el técnico: la pestaña y, en Lienzo, el contenedor abierto; en Escala real, lo resaltado. */
interface Lugar { pestana: Pestana; contenedor?: ID | null; cable?: ID | null; ambos?: ID | null; foco?: ID | null }
const PESTANAS: { id: Pestana; texto: string; Icono: typeof Share2 }[] = [
  { id: "lienzo", texto: "Lienzo", Icono: Share2 },
  { id: "escala", texto: "Escala real", Icono: Ruler },
  { id: "catalogo", texto: "Catálogo", Icono: BookOpen },
  { id: "feedback", texto: "Feedback", Icono: MessageSquare },
];

/** Descarga un texto como archivo .json; false si el navegador no lo permite. */
function descargar(nombre: string, texto: string): boolean {
  try {
    const url = URL.createObjectURL(new Blob([texto], { type: "application/json" }));
    const enlace = document.createElement("a");
    enlace.href = url;
    enlace.download = nombre;
    enlace.click();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
    return true;
  } catch {
    return false;
  }
}

const textoRecuperados = (n: number) => !n ? "" : n === 1
  ? " Un elemento estaba fuera del lienzo y se regresó a la vista."
  : ` ${n} elementos estaban fuera del lienzo y se regresaron a la vista.`;

/** Beta web: lienzo, catálogo y feedback, con la topología guardada en la pestaña. */
/** Qué hacer según el código que devuelve el servidor (tabla en docs/beta/servidor-local.md). */
function pistaSync(detalle: string | null): string | null {
  const codigo = detalle?.match(/código (\w+)/)?.[1];
  if (codigo === "S1") return "El servidor no contestó o respondió con error: revisa docker compose ps y docker compose logs api.";
  if (codigo === "S2") return "Cloudflare no llegó al servidor: el túnel está caído (docker compose logs tunel).";
  if (codigo === "S3") return "SERVIDOR_CLAVE en Cloudflare no coincide con BETA_CLAVE del servidor.";
  if (codigo === "S4") return "El servidor no aceptó los datos: revisa docker compose logs api.";
  if (codigo === "C1") return "Falta una variable en Cloudflare (SERVIDOR_URL o SERVIDOR_CLAVE).";
  return null;
}

export default function BetaApp() {
  const [listo, setListo] = useState(false);
  // en el teléfono los botones van solo con ícono y más juntos para que quepan en una fila
  const angosta = useWindowDimensions().width < 480;
  // mismo corte que el lienzo: en el móvil las acciones del encabezado van en el botón Más
  const compacto = useWindowDimensions().width <= 600;
  // escritorio: barra lateral (plegable) en lugar de la fila de pestañas
  const ancha = useWindowDimensions().width >= 1024;
  const barraPlegada = useUiStore(s => s.barraPlegada);
  const [lugar, setLugar] = useState<Lugar>({ pestana: "lienzo" });
  // cada salto entre vistas (abrir contenedor, ir a escala real) se apila para el botón Volver
  const [pila, setPila] = useState<Lugar[]>([]);
  const pestana = lugar.pestana;
  // contenedor y equipo de donde salió el cable que se siguió: "Volver al origen" regresa directo ahí
  const [origen, setOrigen] = useState<{ contenedor: ID; equipo: ID } | null>(null);
  const setPestana = (p: Pestana) => { setPila([]); setOrigen(null); setLugar({ pestana: p }); };
  const ir = (nuevo: Lugar) => { setPila(previos => [...previos, lugar]); setLugar(nuevo); };
  const seguirSalida = (cable: ID) => {
    const c = connections[cable], contenedor = lugar.contenedor;
    const equipo = c && contenedor ? [c.sourceDeviceId, c.targetDeviceId].find(id => devices[id]?.containerId === contenedor) : undefined;
    if (!origen && contenedor && equipo) setOrigen({ contenedor, equipo });
    ir({ pestana: "lienzo", contenedor, ambos: cable });
  };
  const volverAlOrigen = () => {
    if (!origen) return;
    setPila([]);
    setLugar({ pestana: "lienzo", contenedor: origen.contenedor, foco: origen.equipo });
    setOrigen(null);
  };
  const volver = () => {
    const previo = pila[pila.length - 1];
    if (!previo) { setOrigen(null); setLugar({ pestana }); return; }
    if (pila.length === 1) setOrigen(null);
    setPila(pila.slice(0, -1));
    setLugar(previo);
  };
  const containers = useDataStore(s => s.containers);
  const connections = useDataStore(s => s.connections);
  const devices = useDataStore(s => s.devices);
  const nombreExtremo = (id?: ID) => {
    const d = id ? devices[id] : undefined;
    return d?.containerId && containers[d.containerId] ? containers[d.containerId].name : (d ? catalogoBeta.fichas[d.modelId]?.modelo : undefined) ?? "Equipo";
  };
  const nombreEquipo = (id: ID) => { const d = devices[id]; return (d ? catalogoBeta.fichas[d.modelId]?.modelo : undefined) ?? "el equipo"; };
  // el botón sobra donde ya se está en el origen (dentro del contenedor, sin seguir un cable)
  const verOrigen = !!origen && (pestana !== "lienzo" || !!lugar.ambos || lugar.contenedor !== origen.contenedor);
  const nombreAmbos = (id: ID) => { const c = connections[id]; return c ? `${nombreExtremo(c.sourceDeviceId)} ⇄ ${nombreExtremo(c.targetDeviceId)}` : "Ambos extremos"; };
  const nombreLugar = (l: Lugar) => l.pestana === "escala" ? "Escala real"
    : l.ambos ? nombreAmbos(l.ambos)
    : l.contenedor && containers[l.contenedor] ? containers[l.contenedor].name : "Lienzo";
  const [aviso, setAviso] = useState<string | null>(null);
  const [avisos, setAvisos] = useState<AvisoAgrupado[]>([]);
  const [guiaPoe, setGuiaPoe] = useState<string | null>(null);
  const [usuario, setUsuario] = useState<Usuario | null>(null);
  const [fichaComentada, setFichaComentada] = useState<string | null>(null);
  const [ejemplo, setEjemplo] = useState(false);
  // nodo compartido abierto en solo lectura (va con ejemplo = true: nada se guarda)
  const [compartido, setCompartido] = useState<CompartidoAbierto | null>(null);
  // sin internet: el nodo compartido abierto es la copia guardada en esta fecha
  const [copiaCompartido, setCopiaCompartido] = useState<string | null>(null);
  // ── sin internet: conexión, lo que espera envío y la corrección de un reporte de la cola ──
  const enLinea = useConexion();
  const cola = useCola();
  const [verPendientes, setVerPendientes] = useState(false);
  const [corrigiendo, setCorrigiendo] = useState<(EnvioPendiente & { tipo: "aviso" }) | null>(null);
  const primeraPregunta = cola.find(e => e.estado === "cambio") ?? null;
  const reportes = useReportes(compartido?.id ?? null);
  const [verReportes, setVerReportes] = useState(false);
  const propuestas = usePropuestas(compartido?.id ?? null);
  const [verPropuestas, setVerPropuestas] = useState(false);
  const [verHistorial, setVerHistorial] = useState(false);
  const [publicar, setPublicar] = useState(false);
  // el nodo abierto es una copia de un nodo compartido para proponer un cambio
  const [propuestaLocal, setPropuestaLocal] = useState<PropuestaLocal | null>(null);
  const [enviarPropuesta, setEnviarPropuesta] = useState(false);
  // viendo un nodo compartido: el borrador de cambios que el técnico tiene para él (si tiene)
  const [borrador, setBorrador] = useState<{ id: string; propuesta: PropuestaLocal } | null>(null);  const [avisoResponsabilidad, setAvisoResponsabilidad] = useState(false);
  const [archivo, setArchivo] = useState(false);
  const [masAbierto, setMasAbierto] = useState(false);
  const [verPorQue, setVerPorQue] = useState(false);
  // Mis nodos: el nodo de campo abierto en el lienzo (null: Práctica) y cómo va su guardado
  const [nodo, setNodo] = useState<string | null>(null);
  // El lienzo común del equipo es Práctica: con un nodo de campo, un borrador o el ejemplo abiertos no se sincroniza,
  // para no subir el nodo al lienzo común ni ponerle encima el lienzo común.
  const sincronizacion = useTopologiaCompartida(listo && !ejemplo && !nodo);
  const [guardadoNodo, setGuardadoNodo] = useState<"guardado" | "guardando" | "error">("guardado");
  const [versionNodos, setVersionNodos] = useState(0);
  const nombreDiagrama = useDataStore(s => s.diagram.name);
  useEffect(() => {
    let vivo = true;
    if (!compartido) setBorrador(null);
    else void borradorDe(compartido.id).then(b => { if (vivo) setBorrador(b); });
    return () => { vivo = false; };
  }, [compartido, versionNodos]);
  // la solicitud que mandó el técnico: aprobada, el borrador ya no hace falta; rechazada, se le dice por qué
  const enviadaId = borrador?.propuesta.enviada?.id;
  const estadoEnviada = propuestas.propuestas.find(p => p.id === enviadaId);
  useEffect(() => {
    if (!borrador || !estadoEnviada) return;
    if (estadoEnviada.estado === "aprobada") {
      void borrarNodo(borrador.id).then(() => { setBorrador(null); setAviso(`Se aprobó tu cambio${estadoEnviada.versionCreada ? `: es la versión ${estadoEnviada.versionCreada}` : ""}.`); });
    } else if (estadoEnviada.estado === "rechazada") {
      setAviso(`Rechazaron tu solicitud${estadoEnviada.motivo ? `: ${estadoEnviada.motivo}` : ""}. Toca Editar para corregirla y mandarla otra vez.`);
    }
  }, [borrador, estadoEnviada?.estado]);
  useEffect(() => {
    let vivo = true;
    if (!nodo) setPropuestaLocal(null);
    else void propuestaDeNodo(nodo).then(p => { if (vivo) setPropuestaLocal(p); });
    return () => { vivo = false; };
  }, [nodo]);
  // un solo tutorial: el de la beta (encabezado en escritorio, Más en el móvil); en el lienzo va el ! de recomendaciones
  const [tutorial, setTutorial] = useState(() => !useUiStore.getState().tutorialBetaVisto);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // Novedades: lo no leído se calcula contra la última versión que el técnico abrió
  const novedadesVistas = useUiStore(s => s.novedadesVistas);
  const hayNovedades = sinLeer(novedadesVistas).length > 0;
  const [novedades, setNovedades] = useState<{ vista: string | null; abrir: string | null } | null>(null);
  const abrirNovedades = (abrir: string | null = null) => {
    setNovedades({ vista: novedadesVistas, abrir });
    useUiStore.getState().marcarNovedades(ACTUAL.version);
  };
  const actualizacion = useActualizacion();
  // "Después" esconde el aviso de esa publicación; si sale otra, vuelve a aparecer
  const [actualizacionCerrada, setActualizacionCerrada] = useState<string | null>(null);
  const avisoNueva = actualizacion && actualizacion.version.commit !== actualizacionCerrada ? actualizacion : null;
  // la topología vive en sessionStorage, que sobrevive a la recarga de la misma pestaña
  const recargar = () => {
    escribirSesion();
    // el nodo abierto se guarda antes de recargar
    guardarNodoAbierto().finally(() => { if (typeof window !== "undefined") window.location.reload(); });
  };

  const actualizarUsuario = useCallback(() => { pedirUsuario().then(setUsuario); }, []);

  // la app se guarda para abrirla sin internet; lo pendiente se manda al volver la red
  const mandarPendientes = useCallback(async () => {
    const r = await enviarPendientes();
    if (r.enviados) setAviso(r.enviados === 1 ? "Volvió el internet: se mandó 1 envío pendiente." : `Volvió el internet: se mandaron ${r.enviados} envíos pendientes.`);
    if (r.enviados || r.preguntas) setVersionNodos(v => v + 1);
  }, []);
  useEffect(() => {
    registrarCopiaApp();
    void mandarPendientes();
    const intervalo = setInterval(() => { if (hayRed()) void mandarPendientes(); }, 60000);
    return () => clearInterval(intervalo);
  }, [mandarPendientes]);
  useEffect(() => {
    if (enLinea) { void mandarPendientes(); actualizarUsuario(); sincronizacion.reintentar(); }
  }, [enLinea]);
  // al volver el internet, el nodo compartido abierto como copia se lee otra vez (puede haber versión nueva)
  useEffect(() => {
    if (enLinea && compartido && copiaCompartido) void verCompartido(compartido.id);
  }, [enLinea]);

  useEffect(() => {
    const { restaurada, almacenamiento, recuperados } = iniciarSesion();
    useHistorial.getState().reiniciar();
    setEjemplo(viendoEjemplo());
    setCompartido(viendoCompartido());
    if (!almacenamiento) setAviso("Este navegador no permite guardar en la pestaña: si recargas, la topología se pierde.");
    else if (restaurada) {
      // reescribe ya depurado lo que se recuperó, sin las piezas que no pasaron la revisión
      escribirSesion();
      setAviso(`Se recuperó la topología de esta pestaña.${textoRecuperados(recuperados)}`);
    }
    actualizarUsuario();
    // tras recargar con un nodo abierto, el nodo vuelve al lienzo (en el ejemplo se queda esperando a que salga)
    const id = nodoAbiertoId();
    if (id && !viendoEjemplo()) {
      abrirNodo(id).then(abierto => {
        if (abierto) { setNodo(id); setAviso(`Se recuperó el nodo ${abierto.nombre}.${textoRecuperados(abierto.recuperados)}`); }
        else { volverAPractica(); setAviso("No se encontró el nodo que estaba abierto; regresaste a Práctica."); }
        useHistorial.getState().reiniciar();
        setAvisos(calcularAvisos());
        setListo(true);
      });
    } else {
      if (id) setNodo(id);
      setAvisos(calcularAvisos());
      setListo(true);
    }

    const guardar = () => {
      if (timer.current) clearTimeout(timer.current);
      if (nodoAbiertoId() && !viendoEjemplo()) setGuardadoNodo("guardando");
      timer.current = setTimeout(() => {
        if (!escribirSesion()) setAviso("No se pudo guardar en la pestaña: si recargas, la topología se pierde.");
        guardarNodoAbierto().then(r => {
          if (r === "error") { setGuardadoNodo("error"); setAviso("No se pudo guardar el nodo en este navegador. Descarga un respaldo con Archivo."); return; }
          setGuardadoNodo("guardado");
          if (r === "guardado") setVersionNodos(v => v + 1);
        });
      }, 300);
    };
    // al cerrar o esconder la pestaña se guarda lo pendiente del nodo
    const alSalir = () => { guardarNodoAbierto(); };
    if (typeof window !== "undefined") window.addEventListener?.("pagehide", alSalir);
    // Al poner el primer elemento de un diagrama vacío se pide "Enterado" (también tras Limpiar).
    // Abrir o cerrar el ejemplo no cuenta: el ejemplo ya se marcó antes de cargarse.
    const elementos = (s: ReturnType<typeof useDataStore.getState>) =>
      Object.keys(s.buildings).length + Object.keys(s.containers).length + Object.keys(s.devices).length;
    const quitarDatos = useDataStore.subscribe((sig, prev) => {
      guardar();
      setAvisos(calcularAvisos());
      if (elementos(prev) === 0 && elementos(sig) > 0 && !viendoEjemplo() && !cambiandoLienzo()) setAvisoResponsabilidad(true);
    });
    const quitarCatalogo = useCatalogStore.subscribe((sig, prev) => {
      if (sig.cableTypes !== prev.cableTypes || sig.protocols !== prev.protocols || sig.portTypes !== prev.portTypes ||
          sig.configFieldKeys !== prev.configFieldKeys || sig.containerTypes !== prev.containerTypes) guardar();
    });
    return () => {
      quitarDatos();
      quitarCatalogo();
      if (typeof window !== "undefined") window.removeEventListener?.("pagehide", alSalir);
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
    setAviso(descargar(nombre, texto) ? `Se descargó ${nombre}.` : "Este navegador no permitió descargar el archivo.");
  };

  const descargarNodo = async (id: string) => {
    const guardado = await textoDeNodo(id);
    if (!guardado) { setAviso("No se pudo leer ese nodo."); return; }
    const nombre = nombreArchivo(guardado.nombre);
    setAviso(descargar(nombre, guardado.texto) ? `Se descargó ${nombre}.` : "Este navegador no permitió descargar el archivo.");
  };

  /** Abre un nodo de Mis nodos en el lienzo; lo que estaba abierto queda guardado. */
  const abrirEnLienzo = async (id: string, mensaje?: string) => {
    await guardarNodoAbierto();
    if (viendoEjemplo()) { await cerrarEjemplo(); setEjemplo(false); setCompartido(null); }
    const abierto = await abrirNodo(id);
    if (!abierto) { setAviso("No se pudo abrir ese nodo."); setVersionNodos(v => v + 1); return; }
    pedirGuardadoPersistente();
    useHistorial.getState().reiniciar();
    setNodo(id);
    setGuardadoNodo("guardado");
    setVersionNodos(v => v + 1);
    setPestana("lienzo");
    setAviso(mensaje ?? `Abriste ${abierto.nombre}. Se guarda solo en este navegador.${textoRecuperados(abierto.recuperados)}`);
  };

  const irAPractica = async () => {
    await guardarNodoAbierto();
    if (viendoEjemplo()) { await cerrarEjemplo(); setEjemplo(false); setCompartido(null); }
    volverAPractica();
    useHistorial.getState().reiniciar();
    setNodo(null);
    setVersionNodos(v => v + 1);
    setPestana("lienzo");
    setAviso("Regresaste a Práctica.");
  };

  /** En campo un archivo se vuelve un nodo nuevo: nunca reemplaza al nodo abierto. */
  const importarNodo = () => {
    setArchivo(false);
    const entrada = document.createElement("input");
    entrada.type = "file";
    entrada.accept = ".json,application/json";
    entrada.onchange = async () => {
      const elegido = entrada.files?.[0];
      if (!elegido) return;
      if (elegido.size > MAXIMO_ARCHIVO) { setAviso("Ese archivo es demasiado grande para ser un lienzo exportado."); return; }
      const creado = await importarComoNodo(await elegido.text());
      if (!creado) { setAviso("Ese archivo no es un lienzo exportado de Systecad."); return; }
      await abrirEnLienzo(creado.id, `Se importó como el nodo ${creado.nombre}.`);
    };
    entrada.click();
  };

  const importar = () => {
    if (nodo) { importarNodo(); return; }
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
      const importado = importarLienzo(await elegido.text());
      if (!importado) { setAviso("Ese archivo no es un lienzo exportado de Systecad."); return; }
      useHistorial.getState().reiniciar();
      setAviso(`Se importó el lienzo.${textoRecuperados(importado.recuperados)}`);
    };
    entrada.click();
  };

  const verEjemplo = async () => {
    await guardarNodoAbierto();
    if (!abrirEjemplo()) { setAviso("Este navegador no permite guardar en la pestaña: no se puede abrir el ejemplo sin perder tu topología."); return; }
    useHistorial.getState().reiniciar();
    setEjemplo(true);
    setAviso(null);
    setPestana("lienzo");
  };

  const [pantallaCompleta, setPantallaCompletaEstado] = useState(false);
  // en la web además se pide la pantalla completa del navegador; si no se puede (iPhone), basta con ocultar las barras
  const setPantallaCompleta = (activa: boolean) => {
    setPantallaCompletaEstado(activa);
    if (typeof document === "undefined") return;
    try {
      if (activa && !document.fullscreenElement) document.documentElement.requestFullscreen?.()?.catch(() => undefined);
      if (!activa && document.fullscreenElement) document.exitFullscreen?.()?.catch(() => undefined);
    } catch { /* sin API de pantalla completa */ }
  };
  useEffect(() => {
    if (typeof document === "undefined") return;
    // Esc o el botón atrás salen de la pantalla completa del navegador: el lienzo vuelve con sus barras
    const alCambiar = () => { if (!document.fullscreenElement) setPantallaCompletaEstado(false); };
    document.addEventListener?.("fullscreenchange", alCambiar);
    return () => document.removeEventListener?.("fullscreenchange", alCambiar);
  }, []);
  const cerrarSesion = () => {
    const pendientes = cola.length ? ` Ojo: tienes ${cola.length} ${cola.length === 1 ? "envío" : "envíos"} sin mandar (hechos sin internet) y se borrarán, igual que la copia para usar sin internet.` : "";
    if (confirmar(`¿Cerrar sesión? Tu topología se queda en esta pestaña.${pendientes}`)) void salir();
  };

  const salirEjemplo = async () => {
    await cerrarEjemplo();
    useHistorial.getState().reiniciar();
    setEjemplo(false);
    setCompartido(null);
  };

  /** Abre la versión oficial de un nodo compartido en solo lectura; lo del técnico se queda guardado. */
  const verCompartido = async (id: string) => {
    const r = await leerCompartido(id);
    if (!r.ok) { setAviso(r.mensaje); return; }
    await guardarNodoAbierto();
    const { nodo: n, version: v } = r.datos;
    const meta = { id: n.id, nombre: n.nombre, version: v.numero, aprobadoNombre: v.aprobadoNombre, fecha: v.fecha };
    const abierto = abrirCompartido({ ...meta, datos: v.datos });
    if (!abierto) { setAviso("No se pudo abrir ese nodo en esta pestaña."); return; }
    useHistorial.getState().reiniciar();
    setEjemplo(true);
    setCompartido(meta);
    setCopiaCompartido(r.copia ?? null);
    setPestana("lienzo");
    // la barra de contexto ya dice qué nodo y versión es: aquí solo se avisa si algo no se pudo recuperar
    setAviso(abierto.recuperados ? `${n.nombre} · versión ${v.numero}.${textoRecuperados(abierto.recuperados)}` : null);
  };

  /** Un validador sube un nodo de Mis nodos para que todos lo vean (versión 1). */
  const compartir = async (id: string) => {
    if (id === nodoAbiertoId()) await guardarNodoAbierto();
    const guardado = await textoDeNodo(id);
    if (!guardado) { setAviso("No se pudo leer ese nodo."); return false; }
    if (!confirmar(`¿Compartir ${guardado.nombre}? Todos los técnicos lo verán como versión 1. Tu copia en este navegador no cambia.`)) return false;
    const r = await compartirNodo(guardado.texto);
    setAviso(r.ok ? `Se compartió ${guardado.nombre} como versión 1.` : r.mensaje);
    return r.ok;
  };

  /**
   * Editar el nodo compartido en el mismo diagrama: se abre su borrador (o uno
   * nuevo con la versión oficial). El borrador vive en este navegador, ligado
   * al nodo, y no aparece en Mis nodos.
   */
  const editar = async () => {
    if (!compartido) return;
    setVerPropuestas(false);
    const previo = await borradorDe(compartido.id);
    if (previo) {
      await abrirEnLienzo(previo.id, previo.propuesta.base < compartido.version
        ? `Seguiste con tu borrador, que parte de la versión ${previo.propuesta.base} (la oficial ya es la ${compartido.version}). Al aprobarlo se junta con lo nuevo.`
        : `Editando ${compartido.nombre}. Cuando termines, toca Mandar solicitud de cambio.`);
      return;
    }
    const r = await leerCompartido(compartido.id);
    if (!r.ok) { setAviso(r.mensaje); return; }
    const { nodo: n, version: v } = r.datos;
    const id = await crearPropuestaLocal({ nodoId: n.id, base: v.numero, nombre: n.nombre }, v.datos);
    if (!id) { setAviso("Este navegador no permite guardar: no se puede editar aquí."); return; }
    await abrirEnLienzo(id, `Editando ${n.nombre} (versión ${v.numero}). Cuando termines, toca Mandar solicitud de cambio.`);
  };

  /** Deja el borrador (guardado) y regresa a la vista oficial del nodo. */
  const volverAOficial = async (mensaje?: string) => {
    if (!propuestaLocal) return;
    const nodoId = propuestaLocal.nodoId;
    await guardarNodoAbierto();
    volverAPractica();
    setNodo(null);
    setVersionNodos(v => v + 1);
    await verCompartido(nodoId);
    if (mensaje) setAviso(mensaje);
  };

  const descartarBorrador = async () => {
    if (!nodo || !propuestaLocal) return;
    if (!confirmar(`¿Descartar tus cambios a ${propuestaLocal.nombre}? Se borran de este navegador.${propuestaLocal.enviada ? " La solicitud que ya mandaste sigue en revisión." : ""}`)) return;
    const id = nodo;
    await volverAOficial("Descartaste tus cambios.");
    await borrarNodo(id);
    setBorrador(null);
  };

  const propuestaEnviada = async (id: string | null) => {
    setEnviarPropuesta(false);
    if (!nodo || !propuestaLocal) return;
    if (id === null) {
      // sin internet: ya quedó en la cola (y el borrador marcado); se manda sola al volver la red
      await volverAOficial(`Sin internet: tu solicitud quedó guardada en este dispositivo y se manda sola cuando vuelva la señal. Si ${propuestaLocal.nombre} cambia mientras tanto, te preguntaremos antes de mandarla.`);
      return;
    }
    const enviada = { id, fecha: new Date().toISOString() };
    await marcarPropuestaEnviada(nodo, enviada);
    setPropuestaLocal({ ...propuestaLocal, enviada });
    await volverAOficial(`Tu solicitud se mandó a revisión. Cuando un validador la apruebe, todos verán ${propuestaLocal.nombre} con tu cambio.`);
  };

  /** Decisiones sobre lo que esperaba envío y cuyo nodo cambió mientras no había internet. */
  const accionesPendiente: AccionesPendiente = {
    onMandarAsi: async e => {
      const r = await mandarEnvio({ ...e, estado: "esperando" });
      setAviso(r.ok ? `Se mandó ${e.tipo === "aviso" ? "tu reporte" : "tu solicitud"} de ${e.nombreNodo} (hecho sobre la versión ${e.tipo === "aviso" ? e.cuerpo.version : e.cuerpo.base}).`
        : r.sinRed ? "Todavía no hay internet: se queda en la cola." : r.mensaje);
      if (r.ok) { setVersionNodos(v => v + 1); if (compartido?.id === e.nodo) { void reportes.recargar(); void propuestas.recargar(); } }
    },
    onCambiar: async e => {
      setVerPendientes(false);
      if (e.tipo === "aviso") { setCorrigiendo(e); return; }
      // la solicitud se junta con la versión nueva y se abre el borrador para revisarla
      await guardarNodoAbierto();
      if (nodoAbiertoId() === e.borradorId) { volverAPractica(); setNodo(null); }
      const r = await rehacerSobreActual(e);
      if (typeof r === "string") { setAviso(r); return; }
      await abrirEnLienzo(e.borradorId, `Tu cambio ya está sobre la versión ${r.version} de ${e.nombreNodo}.` +
        (r.conflictos.length ? ` Estas piezas también cambiaron en la versión nueva y se dejó la nueva; revísalas: ${r.conflictos.slice(0, 5).join(", ")}${r.conflictos.length > 5 ? "…" : ""}.` : "") +
        " Revisa y toca Mandar solicitud de cambio.");
    },
    onDescartar: async e => {
      await descartarEnvio(e);
      setVersionNodos(v => v + 1);
      setAviso(e.tipo === "aviso" ? "Descartaste el reporte que estaba por enviar." : "Quitaste la solicitud de la cola; tu borrador sigue en este navegador.");
    },
  };

  /** Un validador publicó su borrador directo: el borrador ya no hace falta. */
  const publicada = async (version: number) => {
    setPublicar(false);
    if (!nodo || !propuestaLocal) return;
    const id = nodo, nombre = propuestaLocal.nombre;
    await volverAOficial(`Publicaste la versión ${version} de ${nombre}. Quedó en el historial con tu nombre.`);
    await borrarNodo(id);
    setBorrador(null);
  };

  // Botón atrás (teléfono o navegador): cierra lo abierto o regresa dentro de la app en vez de salir de Systecad
  useBotonAtras(() => {
    if (verPorQue) { setVerPorQue(false); return true; }
    if (pantallaCompleta) { setPantallaCompleta(false); return true; }
    if (pila.length || lugar.contenedor || lugar.ambos || lugar.cable || lugar.foco) { volver(); return true; }
    if (pestana !== "lienzo") { setPestana("lienzo"); return true; }
    return false;
  }, () => setAviso("Toca atrás otra vez para salir de Systecad."));

  if (!listo) return null;

  // pantalla completa del lienzo: se ocultan encabezado, pestañas y avisos
  const completa = pantallaCompleta && pestana === "lienzo";
  // tablet y escritorio: barra lateral (en tablet, plegada a íconos); teléfono: barra inferior
  const conBarra = !compacto && !completa;
  const cuenta = `v${VERSION}${usuario ? ` · ${usuario.nombre}` : ""}${usuario?.validador ? " · validador" : ""}`;
  const textoSync = !enLinea ? (ejemplo || nodo ? "" : "Práctica se sube al volver el internet") : sincronizacion.estado === "saved" ? "Guardado" : sincronizacion.estado === "saving" ? "Guardando…" : sincronizacion.estado === "loading" ? "Cargando lienzo" : sincronizacion.estado === "error" ? "Sin sincronizar" : "";
  const conBarraInferior = compacto && !completa;
  // en un nodo de campo no hay Limpiar: borrar todo se hace desde Mis nodos, confirmando con el nombre
  const campo = !!nodo && !ejemplo;
  return (
    <View style={{ flex: 1, minHeight: 0, flexDirection: "row", backgroundColor: "#F8FAFC" }}>
      {conBarra ? <BarraLateral seccion={pestana} onSeccion={setPestana} plegada={barraPlegada || !ancha} puedePlegar={ancha} onPlegar={() => useUiStore.getState().alternarBarra()}
        ejemplo={ejemplo} onVerEjemplo={verEjemplo} hayNovedades={hayNovedades} onNovedades={() => abrirNovedades()}
        onTutorial={() => setTutorial(true)} usuario={usuario?.nombre ?? null} onCerrarSesion={cerrarSesion} /> : null}
    <View style={{ flex: 1, minHeight: 0, minWidth: 0, overflow: "hidden" }}>      {completa ? null : <View style={{ backgroundColor: "#fff", borderBottomWidth: 1, borderBottomColor: "#E5E7EB" }}>
        <View style={{ flexDirection: "row", alignItems: "center", gap: angosta ? 4 : 8, paddingHorizontal: angosta ? 8 : 12, paddingTop: 8 }}>
          <Text style={{ fontWeight: "800", color: "#111827", fontSize: 16 }}>Systecad</Text>
          <Text style={{ fontSize: 11, fontWeight: "700", color: "#1D4ED8", backgroundColor: "#DBEAFE", paddingHorizontal: 6, paddingVertical: 2, borderRadius: 999 }}>Beta</Text>
          {!enLinea || cola.length ? <TouchableOpacity onPress={() => setVerPendientes(true)} accessibilityRole="button" testID="beta-sin-internet"
            accessibilityLabel={`${enLinea ? "" : "Sin internet. "}${cola.length ? `${cola.length} por enviar.` : ""} Ver lo pendiente`}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 32, paddingHorizontal: 8, borderRadius: 999,
              backgroundColor: primeraPregunta ? "#FFEDD5" : enLinea ? "#E0F2FE" : "#FEF3C7" }}>
            {enLinea ? null : <CloudOff size={14} color="#92400E" />}
            <Text style={{ fontSize: 11, fontWeight: "800", color: primeraPregunta ? "#9A3412" : enLinea ? "#075985" : "#92400E" }} numberOfLines={1}>
              {enLinea ? `${cola.length} por enviar` : compacto ? (cola.length ? `Sin internet · ${cola.length}` : "Sin internet") : `Sin internet${cola.length ? ` · ${cola.length} por enviar` : ""}`}</Text>
          </TouchableOpacity> : null}
          {sincronizacion.estado === "error" && enLinea
            ? <TouchableOpacity onPress={() => setVerPorQue(v => !v)} accessibilityRole="button" accessibilityLabel="Sin sincronizar: ver por qué" testID="beta-sync-error"
                style={{ flex: 1, minHeight: 32, justifyContent: "center" }}>
                <Text style={{ fontSize: 11, color: "#B91C1C", fontWeight: "700", textDecorationLine: "underline" }} numberOfLines={1}>{compacto ? "Sin sincronizar · ¿por qué?" : `${cuenta} · Sin sincronizar · ¿por qué?`}</Text>
              </TouchableOpacity>
            : <Text style={{ flex: 1, fontSize: 11, color: "#6B7280" }} numberOfLines={1} accessibilityLabel={`Lienzo compartido: ${sincronizacion.estado}`}>{compacto ? textoSync || " " : `${cuenta}${textoSync ? ` · ${textoSync}` : ""}`}</Text>}
          {!compacto && !conBarra && pestana === "lienzo" && !ejemplo ? <TouchableOpacity onPress={verEjemplo} accessibilityRole="button" accessibilityLabel="Ver lienzo de ejemplo" testID="beta-ejemplo"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: angosta ? 0 : 12, borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <Lightbulb size={16} color="#B45309" />
            {angosta ? null : <Text style={{ color: "#B45309", fontWeight: "700" }}>Ver ejemplo</Text>}
          </TouchableOpacity> : null}
          {!compacto && pestana === "lienzo" && !ejemplo ? <TouchableOpacity onPress={() => setArchivo(true)} accessibilityRole="button" accessibilityLabel="Exportar o importar el lienzo" testID="beta-archivo"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: angosta ? 0 : 12, borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <FolderOpen size={16} color="#1D4ED8" />
            {angosta ? null : <Text style={{ color: "#1D4ED8", fontWeight: "700" }}>Archivo</Text>}
          </TouchableOpacity> : null}
          {!compacto && pestana === "lienzo" && !ejemplo && !campo ? <TouchableOpacity onPress={limpiar} accessibilityRole="button" accessibilityLabel="Limpiar topología" testID="beta-limpiar"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <Eraser size={16} color="#B91C1C" />
            {angosta ? null : <Text style={{ color: "#B91C1C", fontWeight: "700" }}>Limpiar</Text>}
          </TouchableOpacity> : null}
          {!compacto && !conBarra ? <TouchableOpacity onPress={() => setPestana("nodos")} accessibilityRole="button" accessibilityLabel="Mis nodos" testID="beta-mis-nodos"
            style={{ flexDirection: "row", alignItems: "center", gap: 6, minHeight: 44, minWidth: 44, justifyContent: "center", paddingHorizontal: angosta ? 0 : 12, borderRadius: 8, borderWidth: 1,
              borderColor: pestana === "nodos" ? "#1D4ED8" : "#E5E7EB", backgroundColor: pestana === "nodos" ? "#EFF6FF" : "#fff" }}>
            <MapPin size={16} color="#1D4ED8" />
            {angosta ? null : <Text style={{ color: "#1D4ED8", fontWeight: "700" }}>Mis nodos</Text>}
          </TouchableOpacity> : null}
          {compacto || conBarra ? null : <TouchableOpacity onPress={() => abrirNovedades()} accessibilityRole="button"
            accessibilityLabel={hayNovedades ? "Novedades (hay algo sin leer)" : "Novedades"} testID="beta-novedades"
            style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <Sparkles size={16} color="#1D4ED8" />
            {hayNovedades ? <View testID="beta-novedades-punto" style={{ position: "absolute", top: 6, right: 6, width: 9, height: 9, borderRadius: 5, backgroundColor: "#2563EB", borderWidth: 1.5, borderColor: "#fff" }} /> : null}
          </TouchableOpacity>}
          {compacto || conBarra ? null : <TouchableOpacity onPress={() => setTutorial(true)} accessibilityRole="button" accessibilityLabel="Ver el tutorial" testID="beta-tutorial"
            style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <CircleHelp size={16} color="#374151" />
          </TouchableOpacity>}
          {compacto || conBarra ? null : <TouchableOpacity onPress={cerrarSesion}
            accessibilityRole="button" accessibilityLabel="Cerrar sesión" testID="beta-salir"
            style={{ minHeight: 44, minWidth: 44, alignItems: "center", justifyContent: "center", borderRadius: 8, borderWidth: 1, borderColor: "#E5E7EB" }}>
            <LogOut size={16} color="#374151" />
          </TouchableOpacity>}
        </View>
        {/* Barra de contexto (nodo compartido, ejemplo o nodo de campo) en su propia fila: se acomoda en varias
            líneas si no cabe, para que sus botones nunca se salgan de la pantalla en el teléfono o la tablet. */}
        {compartido || ejemplo || campo ? <View testID="beta-contexto" style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "center", gap: angosta ? 6 : 8,
          paddingHorizontal: angosta ? 8 : 12, paddingTop: 8, minWidth: 0 }}>
          {compartido ? <View testID="beta-compartido-aviso" style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, minHeight: 28, flexShrink: 1, maxWidth: "100%", borderRadius: 999, backgroundColor: "#CCFBF1" }}
            accessibilityLabel={`Nodo compartido ${compartido.nombre}, versión ${compartido.version}, solo para ver`}>
            <Users size={14} color="#115E59" />
            <Text style={{ color: "#115E59", fontWeight: "700", fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
              {compacto ? `${compartido.nombre} · v${compartido.version}` : `${compartido.nombre} · v${compartido.version} · solo para ver`}</Text>
          </View> : null}
          {compartido && copiaCompartido ? <View testID="beta-compartido-copia" style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, minHeight: 28, borderRadius: 999, backgroundColor: "#FEF3C7" }}
            accessibilityLabel={`Sin internet: copia guardada el ${new Date(copiaCompartido).toLocaleString("es-MX")}`}>
            <CloudOff size={14} color="#92400E" />
            <Text style={{ color: "#92400E", fontWeight: "700", fontSize: 12 }} numberOfLines={1}>
              {compacto ? "Copia guardada" : `Copia guardada · ${new Date(copiaCompartido).toLocaleString("es-MX", { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" })}`}</Text>
          </View> : null}
          {compartido ? <TouchableOpacity onPress={() => setVerReportes(true)} accessibilityRole="button" testID="beta-compartido-reportes"
            accessibilityLabel={`Reportes y observaciones del nodo: ${reportes.avisos.length}`}
            style={estiloBoton("aviso", compacto)}>
            <MessageSquareWarning size={16} color={colorBoton("aviso")} />
            <Text style={textoBoton("aviso")}>{compacto ? reportes.avisos.length : `Reportes (${reportes.avisos.length})`}</Text>
          </TouchableOpacity> : null}
          {compartido ? <TouchableOpacity onPress={() => setVerHistorial(true)} accessibilityRole="button" testID="beta-compartido-historial"
            accessibilityLabel={`Historial de versiones de ${compartido.nombre}`}
            style={estiloBoton("secundario", compacto)}>
            <History size={16} color={colorBoton("secundario")} />
            {compacto ? null : <Text style={textoBoton("secundario")}>Historial</Text>}
          </TouchableOpacity> : null}
          {compartido ? <TouchableOpacity onPress={() => void editar()} accessibilityRole="button" testID="beta-compartido-editar"
            accessibilityLabel={borrador ? `Seguir editando ${compartido.nombre}` : `Editar ${compartido.nombre} y mandar una solicitud de cambio`}
            style={estiloBoton("principal", compacto)}>
            <Pencil size={16} color={colorBoton("principal")} />
            <Text style={textoBoton("principal")}>{compacto ? "Editar" : borrador ? (borrador.propuesta.enviada ? "Editar otra vez" : "Seguir editando") : "Editar"}</Text>
          </TouchableOpacity> : null}
          {compartido ? <TouchableOpacity onPress={() => setVerPropuestas(true)} accessibilityRole="button" testID="beta-compartido-cambios"
            accessibilityLabel={`Cambios del nodo${propuestas.pendientes ? `: ${propuestas.pendientes} pendientes` : ""}`}
            style={estiloBoton("secundario", compacto)}>
            <GitPullRequestArrow size={16} color={colorBoton("secundario")} />
            {compacto ? (propuestas.pendientes ? <Text style={[textoBoton("secundario"), { fontWeight: "800" }]}>{propuestas.pendientes}</Text> : null)
              : <Text style={textoBoton("secundario")}>{propuestas.pendientes ? `Cambios (${propuestas.pendientes})` : "Cambios"}</Text>}
          </TouchableOpacity> : null}
          {compartido ? <TouchableOpacity onPress={salirEjemplo} accessibilityRole="button" accessibilityLabel="Salir del nodo compartido y volver a mi topología" testID="beta-compartido-salir"
            style={estiloBoton("secundario", compacto)}>
            <Undo2 size={16} color={colorBoton("secundario")} />
            <Text style={textoBoton("secundario")}>Salir</Text>
          </TouchableOpacity> : null}
          {ejemplo && !compartido ? <View testID="beta-ejemplo-aviso" style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, minHeight: 28, borderRadius: 999, backgroundColor: "#FEF3C7" }}            accessibilityLabel="Ejemplo solo para ver">
            <Lightbulb size={14} color="#92400E" />
            <Text style={{ color: "#92400E", fontWeight: "700", fontSize: 12 }}>{compacto ? "Ejemplo" : "Ejemplo · solo para ver"}</Text>
          </View> : null}
          {ejemplo && !compartido ? <TouchableOpacity onPress={salirEjemplo} accessibilityRole="button" accessibilityLabel="Salir del ejemplo y volver a mi topología" testID="beta-ejemplo-salir"
            style={estiloBoton("principal", compacto)}>
            <Undo2 size={16} color={colorBoton("principal")} />
            <Text style={textoBoton("principal")}>{compacto ? "Salir" : "Salir del ejemplo"}</Text>
          </TouchableOpacity> : null}
          {campo ? <TouchableOpacity onPress={() => setPestana("nodos")} accessibilityRole="button" testID="beta-nodo-abierto"
            accessibilityLabel={`Nodo abierto: ${nombreDiagrama}. ${guardadoNodo === "error" ? "No se pudo guardar" : guardadoNodo === "guardando" ? "Guardando" : "Guardado"}`}
            style={{ flexDirection: "row", alignItems: "center", gap: 4, paddingHorizontal: 8, minHeight: 28, flexShrink: 1, maxWidth: "100%", borderRadius: 999,
              backgroundColor: guardadoNodo === "error" ? "#FEE2E2" : "#DCFCE7" }}>
            <MapPin size={14} color={guardadoNodo === "error" ? "#B91C1C" : "#166534"} />
            <Text style={{ color: guardadoNodo === "error" ? "#B91C1C" : "#166534", fontWeight: "700", fontSize: 12, flexShrink: 1 }} numberOfLines={1}>
              {compacto ? nombreDiagrama : propuestaLocal ? `Editando: ${nombreDiagrama}` : `Nodo: ${nombreDiagrama}`}</Text>
            {compacto ? null : <Text style={{ color: guardadoNodo === "error" ? "#B91C1C" : "#166534", fontSize: 11 }}>
              · {guardadoNodo === "error" ? "sin guardar" : guardadoNodo === "guardando" ? "guardando…" : "guardado"}</Text>}
          </TouchableOpacity> : null}
          {campo && propuestaLocal ? <TouchableOpacity onPress={() => setEnviarPropuesta(true)} accessibilityRole="button" testID="beta-propuesta-enviar"
            accessibilityLabel={`Mandar solicitud de cambio para ${propuestaLocal.nombre}`}
            style={estiloBoton("principal", compacto)}>
            <GitPullRequestArrow size={16} color={colorBoton("principal")} />
            <Text style={textoBoton("principal")}>{compacto ? "Mandar" : "Mandar solicitud de cambio"}</Text>
          </TouchableOpacity> : null}
          {campo && propuestaLocal && usuario?.validador ? <TouchableOpacity onPress={() => setPublicar(true)} accessibilityRole="button" testID="beta-propuesta-publicar"
            accessibilityLabel={`Publicar sin revisión el cambio a ${propuestaLocal.nombre} (validador)`}
            style={estiloBoton("aviso", compacto)}>
            <ShieldCheck size={16} color={colorBoton("aviso")} />
            <Text style={textoBoton("aviso")}>{compacto ? "Publicar" : "Publicar sin revisión"}</Text>
          </TouchableOpacity> : null}
          {campo && propuestaLocal ? <TouchableOpacity onPress={() => void descartarBorrador()} accessibilityRole="button" testID="beta-propuesta-descartar"
            accessibilityLabel="Descartar mis cambios"
            style={estiloBoton("peligro", compacto)}>
            <Trash2 size={16} color={colorBoton("peligro")} />
            {compacto ? null : <Text style={textoBoton("peligro")}>Descartar</Text>}
          </TouchableOpacity> : null}
          {campo && propuestaLocal ? <TouchableOpacity onPress={() => void volverAOficial("Tus cambios quedaron guardados. Toca Editar para seguir.")} accessibilityRole="button" testID="beta-propuesta-salir"
            accessibilityLabel="Salir y volver a la versión oficial; tus cambios se guardan"
            style={estiloBoton("secundario", compacto)}>
            <Undo2 size={16} color={colorBoton("secundario")} />
            {compacto ? null : <Text style={textoBoton("secundario")}>Salir</Text>}
          </TouchableOpacity> : null}
        </View> : null}
        {conBarra || conBarraInferior ? <View style={{ height: 8 }} /> : <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ flexGrow: 0, width: "100%" }} contentContainerStyle={{ flexGrow: 1 }} accessibilityRole="tablist">          {PESTANAS.map(({ id, texto, Icono }) => {
            const activa = pestana === id;
            return <TouchableOpacity key={id} onPress={() => setPestana(id)} accessibilityRole="tab" accessibilityState={{ selected: activa }} testID={`pestana-${id}`}
              style={{ flex: 1, minWidth: angosta ? 92 : 104, minHeight: 48, flexDirection: "row", alignItems: "center", justifyContent: "center", gap: 6, paddingHorizontal: 8, borderBottomWidth: 3, borderBottomColor: activa ? "#1D4ED8" : "transparent" }}>
              <Icono size={16} color={activa ? "#1D4ED8" : "#6B7280"} />
              <Text numberOfLines={1} style={{ flexShrink: 0, fontWeight: "700", color: activa ? "#1D4ED8" : "#6B7280" }}>{texto}</Text>
            </TouchableOpacity>;
          })}
        </ScrollView>}      </View>}

      {verPorQue && sincronizacion.estado === "error" && !completa ? <View testID="beta-sync-detalle" style={{ paddingHorizontal: 12, paddingVertical: 8, gap: 6, backgroundColor: "#FEF2F2", borderBottomWidth: 1, borderBottomColor: "#FECACA" }}>
        <Text style={{ color: "#991B1B", fontSize: 13, fontWeight: "700" }}>Tus cambios se guardan en este dispositivo, pero no llegan al lienzo compartido.</Text>
        <Text style={{ color: "#7F1D1D", fontSize: 12 }} selectable>{sincronizacion.detalle ?? "No hubo respuesta del servidor."}</Text>
        {pistaSync(sincronizacion.detalle) ? <Text style={{ color: "#7F1D1D", fontSize: 12 }}>{pistaSync(sincronizacion.detalle)}</Text> : null}
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <TouchableOpacity onPress={() => { setVerPorQue(false); sincronizacion.reintentar(); }} accessibilityRole="button" testID="beta-sync-reintentar" style={estiloBoton("principal", compacto)}>
            <Text style={textoBoton("principal")}>Reintentar</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => setVerPorQue(false)} accessibilityRole="button" style={estiloBoton("secundario", compacto)}>
            <Text style={textoBoton("secundario")}>Cerrar</Text>
          </TouchableOpacity>
        </View>
      </View> : null}

      {sincronizacion.conflicto && !completa ? <View testID="beta-conflicto-compartido" style={{ paddingHorizontal: 12, paddingVertical: 8, gap: 6, backgroundColor: "#FFF7ED", borderBottomWidth: 1, borderBottomColor: "#FED7AA" }}>
        <Text style={{ color: "#9A3412", fontSize: 13, fontWeight: "700" }}>
          {sincronizacion.conflicto.lienzoLocal
            ? "Este dispositivo tiene una topología local distinta a la compartida. Elige cuál conservar."
            : `${sincronizacion.conflicto.autor} guardó cambios mientras editabas. Elige qué versión conservar.`}
        </Text>
        <View style={{ flexDirection: "row", gap: 8, flexWrap: "wrap" }}>
          <TouchableOpacity onPress={() => void sincronizacion.resolver("remote")} accessibilityRole="button" testID="beta-conflicto-cargar"
            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 8, borderWidth: 1, borderColor: "#C2410C", backgroundColor: "#fff" }}>
            <Text style={{ color: "#9A3412", fontWeight: "700" }}>Cargar cambios del equipo</Text>
          </TouchableOpacity>
          <TouchableOpacity onPress={() => void sincronizacion.resolver("local")} accessibilityRole="button" testID="beta-conflicto-publicar"
            style={{ minHeight: 44, justifyContent: "center", paddingHorizontal: 12, borderRadius: 8, backgroundColor: "#C2410C" }}>
            <Text style={{ color: "#fff", fontWeight: "700" }}>Publicar mis cambios</Text>
          </TouchableOpacity>
        </View>
      </View> : null}

      {primeraPregunta && !completa ? <View testID="beta-envio-cambio" style={{ paddingHorizontal: 12, paddingVertical: 8, gap: 6, backgroundColor: "#FFF7ED", borderBottomWidth: 1, borderBottomColor: "#FED7AA" }}>
        <Text style={{ color: "#9A3412", fontSize: 13, fontWeight: "700" }}>{textoCambio(primeraPregunta)}</Text>
        <BotonesCambio key={primeraPregunta.id} e={primeraPregunta} acciones={accionesPendiente} compacto={compacto} />
        {cola.filter(e => e.estado === "cambio").length > 1 ? <TouchableOpacity onPress={() => setVerPendientes(true)} accessibilityRole="button">
          <Text style={{ color: "#9A3412", fontSize: 12, textDecorationLine: "underline" }}>Hay {cola.filter(e => e.estado === "cambio").length - 1} más por decidir · ver todo</Text>
        </TouchableOpacity> : null}
      </View> : null}

      {completa ? null : avisoNueva
        ? <AvisoVersion modo="nueva" v={avisoNueva.version} compacto={compacto} pierdeSesion={avisoNueva.pierdeSesion}
          onDetalle={() => abrirNovedades(avisoNueva.version.version)} onCerrar={() => setActualizacionCerrada(avisoNueva.version.commit)}
          onRecargar={recargar} onArchivo={() => setArchivo(true)} />
        // lo nuevo de esta versión ya no ocupa una franja arriba del lienzo: queda el punto azul en Novedades / Más
        : null}
      {!completa && (pila.length > 0 || (pestana === "lienzo" && lugar.contenedor)) ? <View testID="beta-navegacion"
        style={{ flexDirection: "row", alignItems: "center", gap: 8, paddingHorizontal: angosta ? 8 : 12, paddingVertical: 4, backgroundColor: "#EEF2FF", borderBottomWidth: 1, borderBottomColor: "#C7D2FE" }}>
        <TouchableOpacity onPress={volver} accessibilityRole="button" accessibilityLabel={`Volver a ${nombreLugar(pila[pila.length - 1] ?? { pestana })}`} testID="beta-volver"
          style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 40, paddingHorizontal: 10, borderRadius: 8, backgroundColor: "#fff", borderWidth: 1, borderColor: "#C7D2FE" }}>
          <ChevronLeft size={16} color="#3730A3" />
          <Text style={{ color: "#3730A3", fontWeight: "700" }} numberOfLines={1}>{angosta ? "Volver" : `Volver a ${nombreLugar(pila[pila.length - 1] ?? { pestana })}`}</Text>
        </TouchableOpacity>
        {verOrigen && origen ? <TouchableOpacity onPress={volverAlOrigen} accessibilityRole="button" testID="beta-volver-origen"
          accessibilityLabel={`Volver al origen: ${nombreEquipo(origen.equipo)} en ${containers[origen.contenedor]?.name ?? "el contenedor"}`}
          style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 40, paddingHorizontal: 10, borderRadius: 8, backgroundColor: "#3730A3" }}>
          <LocateFixed size={16} color="#fff" />
          {angosta ? null : <Text style={{ color: "#fff", fontWeight: "700", maxWidth: 260 }} numberOfLines={1}>
            Volver a {nombreEquipo(origen.equipo)} en {containers[origen.contenedor]?.name ?? "el contenedor"}</Text>}
        </TouchableOpacity> : null}
        <Text style={{ flex: 1, color: "#3730A3", fontSize: 13 }} numberOfLines={1}>
          {pestana === "lienzo" && lugar.ambos ? nombreAmbos(lugar.ambos)
            : pestana === "lienzo" && lugar.contenedor ? `Dentro de ${containers[lugar.contenedor]?.name ?? "el contenedor"}`
            : lugar.cable ? "Cable resaltado" : lugar.contenedor ? `${containers[lugar.contenedor]?.name ?? ""} a escala` : ""}
        </Text>
        {pestana === "lienzo" && (lugar.contenedor || lugar.ambos) ? <TouchableOpacity
          onPress={() => ir(lugar.ambos ? { pestana: "escala", cable: lugar.ambos } : { pestana: "escala", contenedor: lugar.contenedor })}
          accessibilityRole="button" testID="beta-ver-escala"
          style={{ flexDirection: "row", alignItems: "center", gap: 4, minHeight: 40, paddingHorizontal: 10, borderRadius: 8, backgroundColor: "#fff", borderWidth: 1, borderColor: "#C7D2FE" }}>
          <Ruler size={16} color="#3730A3" />
          {angosta ? null : <Text style={{ color: "#3730A3", fontWeight: "700" }}>Ver a escala</Text>}
        </TouchableOpacity> : null}
      </View> : null}
      <View style={{ flex: 1, minHeight: 0, minWidth: 0, width: "100%", alignSelf: "stretch", display: pestana === "lienzo" ? "flex" : "none" }}>
        {aviso && !completa ? <TouchableOpacity onPress={() => setAviso(null)} style={{ padding: 8, backgroundColor: "#EFF6FF" }}>
          <Text style={{ color: "#1E3A8A" }}>{aviso}  Cerrar</Text>
        </TouchableOpacity> : null}
        {completa ? null : <AvisosDiagrama avisos={avisos} onVerCompatibles={() => setGuiaPoe(textoGuiaPoe(Object.values(catalogoBeta.fichas)))} />}
        {guiaPoe ? <TouchableOpacity onPress={() => setGuiaPoe(null)} style={{ padding: 8, backgroundColor: "#EFF6FF" }}>
          <Text style={{ color: "#1E3A8A" }}>{guiaPoe}  Cerrar</Text>
        </TouchableOpacity> : null}
        <View pointerEvents={sincronizacion.estado === "loading" ? "none" : "auto"} style={{ flex: 1, minWidth: 0, width: "100%", alignSelf: "stretch" }}>
          <CanvasScreen onVerCompatibles={() => setGuiaPoe(textoGuiaPoe(Object.values(catalogoBeta.fichas)))} conRecomendaciones onVerEjemplo={ejemplo ? undefined : verEjemplo} soloLectura={ejemplo}
            contenedorId={pestana === "lienzo" ? lugar.contenedor : null} ambosDe={pestana === "lienzo" ? lugar.ambos : null} cableInicial={lugar.cable}
            pantallaCompleta={completa} onPantallaCompleta={setPantallaCompleta}
            onAbrirContenedor={id => ir({ pestana: "lienzo", contenedor: id })}
            focoInicial={pestana === "lienzo" ? lugar.foco : null}
            onSalida={seguirSalida} autor={usuario?.nombre}
            extraDetalle={compartido ? objeto => <ReportesDeObjetivo nodo={compartido.id} nombreNodo={compartido.nombre} version={compartido.version} objeto={objeto} reportes={reportes} /> : undefined}
            extraCable={compartido ? objeto => <BotonReportes nodo={compartido.id} nombreNodo={compartido.nombre} version={compartido.version} objeto={objeto} reportes={reportes} /> : undefined} />
        </View>
      </View>
      {pestana === "escala" ? <View style={{ flex: 1, minHeight: 0 }}>
        <EscalaReal key={`${lugar.cable ?? ""}|${lugar.contenedor ?? ""}`} cableResaltado={lugar.cable} contenedorResaltado={lugar.contenedor}
          soloLectura={ejemplo} onAbrirContenedor={id => ir({ pestana: "lienzo", contenedor: id, cable: lugar.cable })}
          onAbrirEquipo={id => ir({ pestana: "lienzo", foco: id })} />
      </View> : null}
      {pestana === "nodos" ? <View style={{ flex: 1, minHeight: 0 }}>
        {aviso ? <TouchableOpacity onPress={() => setAviso(null)} style={{ padding: 8, backgroundColor: "#EFF6FF" }}>
          <Text style={{ color: "#1E3A8A" }}>{aviso}  Cerrar</Text>
        </TouchableOpacity> : null}
        <MisNodos version={versionNodos} abierto={nodo} onAbrir={id => abrirEnLienzo(id)} onPractica={irAPractica}
          onImportar={importarNodo} onDescargar={descargarNodo} onAviso={setAviso}
          validador={!!usuario?.validador} compartidoAbierto={compartido?.id ?? null} onVerCompartido={verCompartido} onCompartir={compartir} />
      </View> : null}
      <View style={{ flex: 1, minHeight: 0, display: pestana === "catalogo" ? "flex" : "none" }}>
        <CatalogoBeta usuario={usuario} onDecision={actualizarUsuario}
          onComentar={slug => { setFichaComentada(slug); setPestana("feedback"); }} />
      </View>
      <View style={{ flex: 1, minHeight: 0, display: pestana === "feedback" ? "flex" : "none" }}>
        <FeedbackBeta usuario={usuario} ficha={fichaComentada} onQuitarFicha={() => setFichaComentada(null)} />
      </View>
      {conBarraInferior ? <BarraInferior seccion={pestana} onSeccion={setPestana} onMas={() => setMasAbierto(true)} masActivo={masAbierto || pestana === "feedback"}
        hayNovedades={hayNovedades} /> : null}
      {conBarraInferior ? <MenuMas abierto={masAbierto} onCerrar={() => setMasAbierto(false)} ejemplo={ejemplo} campo={campo} onFeedback={() => setPestana("feedback")} onVerEjemplo={verEjemplo} onArchivo={() => setArchivo(true)} onLimpiar={limpiar}
        onTutorial={() => setTutorial(true)} onCerrarSesion={cerrarSesion}
        hayNovedades={hayNovedades} onNovedades={() => abrirNovedades()} cuenta={cuenta} /> : null}
      {compartido ? <PanelPropuestas visible={verPropuestas} nodo={compartido.id} nombre={compartido.nombre} version={compartido.version}
        validador={!!usuario?.validador} propuestas={propuestas} onProponer={() => void editar()} onCerrar={() => setVerPropuestas(false)}
        onAprobada={v => { setVerPropuestas(false); void verCompartido(compartido.id).then(() => setAviso(`Aprobado: ${compartido.nombre} ya está en la versión ${v}.`)); }} /> : null}
      {compartido && verHistorial ? <PanelHistorial visible nodo={compartido.id} nombre={compartido.nombre} version={compartido.version}
        validador={!!usuario?.validador} usuario={usuario?.nombre ?? ""} onCerrar={() => setVerHistorial(false)}
        onRestaurada={v => { setVerHistorial(false); void verCompartido(compartido.id).then(() => setAviso(`Restauraste: ${compartido.nombre} ya está en la versión ${v}.`)); }} /> : null}
      {propuestaLocal && campo && usuario?.validador ? <FormPublicar visible={publicar} propuesta={propuestaLocal} usuario={usuario.nombre}
        onCerrar={() => setPublicar(false)} onPublicada={v => void publicada(v)} /> : null}
      {propuestaLocal && campo && nodo ? <FormPropuesta visible={enviarPropuesta} propuesta={propuestaLocal} borradorId={nodo} onCerrar={() => setEnviarPropuesta(false)}
        onEnviada={id => void propuestaEnviada(id)} /> : null}
      {compartido ? <PanelReportes visible={verReportes} nodo={compartido.id} nombre={compartido.nombre} version={compartido.version}
        reportes={reportes} onCerrar={() => setVerReportes(false)} /> : null}
      <NovedadesBeta visible={!!novedades} vista={novedades?.vista ?? null} abrir={novedades?.abrir} actualizacion={actualizacion}
        onCerrar={() => setNovedades(null)} onRecargar={recargar} onArchivo={() => { setNovedades(null); setArchivo(true); }} />
      <PanelPendientes visible={verPendientes} cola={cola} enLinea={enLinea} acciones={accionesPendiente} onReintentar={mandarPendientes} onCerrar={() => setVerPendientes(false)} />
      {corrigiendo ? <FormReporte visible nodo={corrigiendo.nodo} nombreNodo={corrigiendo.nombreNodo} version={corrigiendo.versionActual ?? corrigiendo.cuerpo.version}
        inicial={corrigiendo.cuerpo}
        objeto={corrigiendo.cuerpo.objetivoId && corrigiendo.cuerpo.objetivoTipo
          ? { tipo: corrigiendo.cuerpo.objetivoTipo, id: corrigiendo.cuerpo.objetivoId, nombre: corrigiendo.cuerpo.objetivoNombre ?? "" } : null}
        onCerrar={() => setCorrigiendo(null)}
        onListo={enCola => {
          const viejo = corrigiendo;
          setCorrigiendo(null);
          void quitarDeCola(viejo.id).then(() => {
            setAviso(enCola ? "Sin internet otra vez: el reporte corregido quedó guardado y se manda al volver la señal." : `Se publicó tu reporte corregido en ${viejo.nombreNodo}.`);
            if (compartido?.id === viejo.nodo) void reportes.recargar();
          });
        }} /> : null}
      <ArchivoLienzo visible={archivo} campo={campo} onExportar={exportar} onImportar={importar} onCerrar={() => setArchivo(false)} />
      <AvisoResponsabilidad visible={avisoResponsabilidad} onEnterado={() => setAvisoResponsabilidad(false)} />
      <TutorialBeta visible={tutorial} onCerrar={noMostrar => { if (noMostrar) useUiStore.getState().ocultarTutorialBeta(); setTutorial(false); }} />
    </View>
    </View>
  );
}
