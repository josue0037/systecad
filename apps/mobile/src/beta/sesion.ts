import { ESTRUCTURAS } from "@compuzells/core";
import { conTiposBase, useCatalogStore } from "../topology-app/store/catalogStore";
import { useDataStore } from "../topology-app/store/dataStore";
import type { CatalogEntry } from "../topology-app/types";
import { catalogoBeta } from "./catalogo";
import { armarEjemplo } from "./ejemplo";
import { alLienzoVisible } from "../topology-app/utils/posiciones";
import { esHex } from "../topology-app/utils/colorCable";
import { marcaValida } from "../topology-app/utils/estados";
import { almacenIndexedDB, armarNodo, nombreSinRepetir, nuevoIdNodo, renombrarDatos, resumirDatos, type AlmacenNodos, type AlmacenEstadoNube } from "./nodos";

/** Sube cuando cambie la forma de lo guardado; una sesión de otro formato se descarta. */
export const FORMATO_SESION = 1;
const CLAVE = "systecad-beta-sesion";
/** Marca que la pestaña está viendo el ejemplo; la topología del técnico se queda intacta en CLAVE. */
const CLAVE_EJEMPLO = "systecad-beta-ejemplo";
/** Id del nodo de campo abierto en esta pestaña; sin él, el lienzo es Práctica. */
const CLAVE_NODO = "systecad-beta-nodo";
const LISTAS = ["containerTypes", "configFieldKeys", "cableTypes", "protocols", "portTypes"] as const;

type Datos = ReturnType<typeof useDataStore.getState>;
type Registro = Record<string, Record<string, unknown>>;

function almacen(): Storage | null {
  try { return typeof sessionStorage === "undefined" ? null : sessionStorage; } catch { return null; }
}

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const esNumero = (v: unknown) => typeof v === "number" && Number.isFinite(v);
const esTexto = (v: unknown) => typeof v === "string";
const opcional = (v: unknown) => v === undefined || esTexto(v);

/** Quédate solo con las entradas cuyo id coincide con su clave y pasan `valida`. */
function filtrar(valor: unknown, valida: (item: Record<string, unknown>) => boolean): Registro {
  if (!esObjeto(valor)) return {};
  return Object.fromEntries(Object.entries(valor).filter(([id, item]) => esObjeto(item) && item.id === id && valida(item))) as Registro;
}

function listaValida(valor: unknown): CatalogEntry[] | undefined {
  if (!Array.isArray(valor)) return undefined;
  const lista = valor.filter((e): e is CatalogEntry => esObjeto(e) && esTexto(e.id) && esTexto(e.label) && opcional(e.icon));
  return lista.length ? lista : undefined;
}

/** Lugar a escala: { u }, { alturaMm } o { xMm, yMm }, todos números. */
const montajeValido = (m: unknown) => esObjeto(m) && (
  (Object.keys(m).length === 1 && (esNumero(m.u) || esNumero(m.alturaMm))) ||
  (Object.keys(m).length === 2 && esNumero(m.xMm) && esNumero(m.yMm)));

/** Un campo opcional que no pasa la revisión se quita sin descartar la pieza entera. */
const sinCampoInvalido = (registro: Registro, campo: string, valido: (v: unknown) => boolean): Registro =>
  Object.fromEntries(Object.entries(registro).map(([id, item]) => {
    if (item[campo] === undefined || valido(item[campo])) return [id, item];
    const copia = { ...item };
    delete copia[campo];
    return [id, copia];
  }));

/**
 * Lo guardado es del navegador del técnico y cualquiera puede editarlo: se
 * revisa pieza por pieza y lo que no encaja se descarta en lugar de romper el lienzo.
 */
export function leerSesion(texto: string | null): { datos: Partial<Datos>; listas: Partial<Record<typeof LISTAS[number], CatalogEntry[]>>; recuperados: number } | null {
  if (!texto) return null;
  let crudo: unknown;
  try { crudo = JSON.parse(texto); } catch { return null; }
  if (!esObjeto(crudo) || crudo.formato !== FORMATO_SESION || !esObjeto(crudo.datos)) return null;
  const d = crudo.datos;
  const buildings = filtrar(d.buildings, b => esTexto(b.name) && esNumero(b.x) && esNumero(b.y));
  const containers = filtrar(d.containers, c => esTexto(c.name) && esTexto(c.typeId) && esNumero(c.x) && esNumero(c.y) &&
    (c.buildingId === undefined || (esTexto(c.buildingId) && !!buildings[c.buildingId as string])));
  const devices = filtrar(d.devices, e => esTexto(e.modelId) && !!catalogoBeta.deviceModels[e.modelId as string] &&
    Array.isArray(e.config) && (e.ports === undefined || Array.isArray(e.ports)) &&
    (e.ajustes === undefined || (esObjeto(e.ajustes) && Object.values(e.ajustes).every(esTexto))) &&
    esNumero(e.x) && esNumero(e.y) &&
    (e.buildingId === undefined || (esTexto(e.buildingId) && !!buildings[e.buildingId as string])) &&
    (e.containerId === undefined || (esTexto(e.containerId) && !!containers[e.containerId as string])));
  const connections = filtrar(d.connections, c => esTexto(c.sourceDeviceId) && esTexto(c.targetDeviceId) &&
    !!devices[c.sourceDeviceId as string] && !!devices[c.targetDeviceId as string] && esTexto(c.cableTypeId) &&
    opcional(c.sourcePort) && opcional(c.targetPort));
  const containersRevisados = sinCampoInvalido(containers, "estructura", v => esTexto(v) && Object.prototype.hasOwnProperty.call(ESTRUCTURAS, v));
  // marcas de campo: una marca mal formada se quita sola, sin tirar el equipo ni el resto de sus marcas
  const devicesRevisados = Object.fromEntries(Object.entries(sinCampoInvalido(sinCampoInvalido(devices, "montaje", montajeValido),
    "estadoCambio", v => esObjeto(v) && esTexto(v.fecha) && opcional(v.motivo) && opcional(v.autor)))
    .map(([id, e]) => {
      if (e.puertosEstado === undefined) return [id, e];
      const marcas = esObjeto(e.puertosEstado) ? Object.fromEntries(Object.entries(e.puertosEstado).filter(([, m]) => marcaValida(m))) : {};
      const copia = { ...e, puertosEstado: marcas };
      if (!Object.keys(marcas).length) delete (copia as Record<string, unknown>).puertosEstado;
      return [id, copia];
    })) as Registro;
  // un color a mano tiene que ser un código #RRGGBB; si no, el cable vuelve al color de su tipo
  const connectionsRevisadas = sinCampoInvalido(sinCampoInvalido(sinCampoInvalido(connections, "color", esTexto), "colorManual",
    v => typeof v === "boolean"), "estado", marcaValida);
  for (const [id, c] of Object.entries(connectionsRevisadas)) {
    if (c.colorManual && !esHex(c.color)) connectionsRevisadas[id] = { ...c, colorManual: false };
  }
  const diagram = esObjeto(d.diagram) && esTexto(d.diagram.id) && esTexto(d.diagram.name) ? d.diagram : undefined;
  const listasCrudas = esObjeto(crudo.listas) ? crudo.listas : {};
  const listas: Partial<Record<typeof LISTAS[number], CatalogEntry[]>> =
    Object.fromEntries(LISTAS.map(k => [k, listaValida(listasCrudas[k])]).filter(([, v]) => v));
  if (listas.containerTypes) listas.containerTypes = conTiposBase(listas.containerTypes);
  // lo que quedó fuera del lienzo (a la izquierda o arriba) vuelve a verse
  const { datos, recuperados } = alLienzoVisible({ ...(diagram ? { diagram: diagram as unknown as Datos["diagram"] } : {}),
    buildings: buildings as unknown as Datos["buildings"], containers: conFotos(containersRevisados) as unknown as Datos["containers"],
    devices: conFotos(devicesRevisados) as unknown as Datos["devices"], connections: connectionsRevisadas as unknown as Datos["connections"] });
  return { datos, listas, recuperados };
}

/** Las fotos que el técnico agregue no se guardan: pesan y sessionStorage tiene ~5 MB. */
function sinFotos<T extends object>(registro: Record<string, T>): Record<string, T> {
  return Object.fromEntries(Object.entries(registro).map(([id, item]) =>
    [id, { ...item, ...("photos" in item ? { photos: [] } : {}), ...("photo" in item ? { photo: undefined } : {}) }]));
}

/** Contenedores y equipos siempre llevan su lista de fotos (vacía tras recargar). */
const conFotos = (registro: Registro): Registro =>
  Object.fromEntries(Object.entries(registro).map(([id, item]) => [id, { ...item, photos: [] }]));

/** La topología de la pestaña tal como se guarda (sin fotos); también va adjunta al feedback. */
export function instantanea() {
  const d = useDataStore.getState();
  const c = useCatalogStore.getState();
  return {
    formato: FORMATO_SESION,
    datos: { diagram: d.diagram, buildings: sinFotos(d.buildings), containers: sinFotos(d.containers),
      devices: sinFotos(d.devices), connections: d.connections },
    listas: Object.fromEntries(LISTAS.map(k => [k, c[k]])),
  };
}

export function escribirSesion(): boolean {
  const s = almacen();
  if (!s) return false;
  // lo que se mueva en el ejemplo no se guarda: siempre vuelve a su estado original
  if (viendoEjemplo()) return true;
  // con un nodo abierto, Práctica se queda como estaba: el nodo se guarda en Mis nodos
  if (nodoAbiertoId()) return true;
  try {
    s.setItem(CLAVE, JSON.stringify(instantanea()));
    return true;
  } catch {
    return false;
  }
}

/** Carga el catálogo empaquetado y, si hay, la topología guardada en esta pestaña. */
export function iniciarSesion(): { restaurada: boolean; almacenamiento: boolean; recuperados: number } {
  useCatalogStore.setState({
    classifications: catalogoBeta.classifications,
    deviceTypesByClassification: catalogoBeta.deviceTypesByClassification,
    fichas: catalogoBeta.fichas,
  });
  useDataStore.setState({ deviceModels: catalogoBeta.deviceModels });
  const s = almacen();
  if (viendoEjemplo()) {
    cargarEjemplo();
    return { restaurada: false, almacenamiento: !!s, recuperados: 0 };
  }
  if (nodoAbiertoId()) return { restaurada: false, almacenamiento: !!s, recuperados: 0 };
  const previa = cargarGuardada();
  return { restaurada: !!previa, almacenamiento: !!s, recuperados: previa?.recuperados ?? 0 };
}

/** true mientras se cambia de topología (Práctica, un nodo): no es algo que el técnico haya puesto. */
let cambiando = false;
export const cambiandoLienzo = () => cambiando;
function cambiar(f: () => void) {
  cambiando = true;
  try { f(); } finally { cambiando = false; }
}

/** Pone en el lienzo la topología guardada en la pestaña, o lo deja vacío si no hay. */
function cargarGuardada(): ReturnType<typeof leerSesion> {
  let previa: ReturnType<typeof leerSesion> = null;
  try { previa = leerSesion(almacen()?.getItem(CLAVE) ?? null); } catch { previa = null; }
  // el nombre también se restablece: si venía de un nodo, no debe quedarse en Práctica
  cambiar(() => useDataStore.setState({ diagram: { ...useDataStore.getState().diagram, name: "Nuevo diagrama" },
    ...(previa?.datos ?? { buildings: {}, containers: {}, devices: {}, connections: {} }) }));
  if (previa) useCatalogStore.setState(previa.listas);
  return previa;
}

function cargarEjemplo() {
  const { datos, cableTypes } = armarEjemplo(catalogoBeta.fichas, useCatalogStore.getState().cableTypes);
  useCatalogStore.setState({ cableTypes });
  useDataStore.setState(datos);
}

export function viendoEjemplo(): boolean {
  try { return almacen()?.getItem(CLAVE_EJEMPLO) === "1"; } catch { return false; }
}

/**
 * Botón Ver ejemplo: guarda primero la topología del técnico y abre el ejemplo
 * recién armado. Sin almacenamiento en la pestaña no se abre, porque al salir
 * no habría de dónde recuperar su trabajo.
 */
export function abrirEjemplo(): boolean {
  const s = almacen();
  if (!s || !escribirSesion()) return false;
  try { s.setItem(CLAVE_EJEMPLO, "1"); } catch { return false; }
  cargarEjemplo();
  return true;
}

/** Sale del ejemplo y regresa la topología del técnico tal como la dejó (su nodo, si tenía uno abierto). */
export async function cerrarEjemplo(): Promise<void> {
  try { almacen()?.removeItem(CLAVE_EJEMPLO); } catch { /* sin almacenamiento: igual se recarga lo guardado */ }
  const id = nodoAbiertoId();
  if (!id || !(await abrirNodo(id))) cargarGuardada();
}

/** Botón Limpiar: vacía el lienzo y lo guardado en la pestaña. */
export function limpiarSesion() {
  try { almacen()?.removeItem(CLAVE); } catch { /* sin almacenamiento: basta con vaciar el lienzo */ }
  useDataStore.setState({ buildings: {}, containers: {}, devices: {}, connections: {} });
}

/** Un archivo exportado no debería pasar de esto; más grande, se rechaza sin leerlo. */
export const MAXIMO_ARCHIVO = 2 * 1024 * 1024;

/** Botón Exportar: la topología del lienzo como texto .json (sin fotos), con un nombre de archivo legible. */
export function exportarLienzo(hoy = new Date()): { nombre: string; texto: string } {
  const base = (useDataStore.getState().diagram?.name ?? "topologia").normalize("NFD").replace(/[̀-ͯ]/g, "")
    .toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 40) || "topologia";
  const fecha = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, "0")}-${String(hoy.getDate()).padStart(2, "0")}`;
  return { nombre: `systecad-${base}-${fecha}.json`, texto: JSON.stringify(instantanea(), null, 1) };
}

/**
 * Botón Importar: reemplaza el lienzo con un archivo exportado. Pasa por la
 * misma revisión que lo guardado en la pestaña; si no es un diagrama válido, no toca nada.
 */
export function importarLienzo(texto: string): { recuperados: number } | null {
  if (texto.length > MAXIMO_ARCHIVO) return null;
  const archivo = leerSesion(texto);
  if (!archivo) return null;
  // importar a Práctica sí cuenta como poner elementos (pide el "Enterado" si el lienzo estaba vacío)
  useDataStore.setState({ buildings: {}, containers: {}, devices: {}, connections: {}, ...archivo.datos });
  useCatalogStore.setState(archivo.listas);
  escribirSesion();
  return { recuperados: archivo.recuperados };
}

function ponerEnLienzo(archivo: NonNullable<ReturnType<typeof leerSesion>>) {
  cambiar(() => {
    useDataStore.setState({ buildings: {}, containers: {}, devices: {}, connections: {}, ...archivo.datos });
    useCatalogStore.setState(archivo.listas);
  });
}

// ---------- Mis nodos (campo) ----------

let almacenes: { nodos: AlmacenNodos; nube: AlmacenEstadoNube } | null | undefined;
/** IndexedDB v2 del navegador (nodos + nube), o null si no hay dónde guardar. */
export function almacenNodos(): { nodos: AlmacenNodos; nube: AlmacenEstadoNube } | null {
  if (almacenes === undefined) almacenes = almacenIndexedDB();
  return almacenes;
}

export function nodoAbiertoId(): string | null {
  try { return almacen()?.getItem(CLAVE_NODO) || null; } catch { return null; }
}

function marcarNodo(id: string | null) {
  try { if (id) almacen()?.setItem(CLAVE_NODO, id); else almacen()?.removeItem(CLAVE_NODO); } catch { /* solo dura mientras no se recargue */ }
}

/** Último texto guardado del nodo abierto: si el lienzo no cambió, no se reescribe. */
let ultimoGuardado: string | null = null;

/**
 * Pone un nodo en el lienzo. Pasa por la misma revisión que un archivo
 * importado; si ya no existe o no es válido, el lienzo no se toca.
 * Si faltan equipos o cables (catálogo antiguo), se abre en solo lectura (CU5b).
 */
export async function abrirNodo(id: string): Promise<{
  nombre: string;
  recuperados: number;
  soloLectura: boolean;
  faltanEquipos: number;
  faltanCables: number;
} | null> {
  const almacN = almacenNodos();
  if (!almacN) return null;
  const nodo = await almacN.nodos.leer(id).catch(() => null);
  const archivo = nodo ? leerSesion(nodo.datos) : null;
  if (!nodo || !archivo) return null;
  // Guarda de pérdida (CU5): comparar qué deja leerSesion vs. qué dice resumirDatos
  const antes = resumirDatos(nodo.datos);
  const faltanEq = (antes.equipos ?? 0) - Object.keys(archivo.datos.devices ?? {}).length;
  const faltanCbl = (antes.conexiones ?? 0) - Object.keys(archivo.datos.connections ?? {}).length;
  const soloLectura = faltanEq > 0 || faltanCbl > 0;
  // Práctica se guarda tal como está antes de que el nodo ocupe el lienzo
  if (!nodoAbiertoId() && !viendoEjemplo()) escribirSesion();
  ponerEnLienzo(archivo);
  marcarNodo(id);
  ultimoGuardado = JSON.stringify(instantanea());
  return { nombre: nodo.nombre, recuperados: archivo.recuperados, soloLectura, faltanEquipos: faltanEq, faltanCables: faltanCbl };
}

/** Guarda el lienzo en el nodo abierto. "sin-cambios" también cuando no hay nodo abierto o se ve el ejemplo. */
export async function guardarNodoAbierto(): Promise<"guardado" | "sin-cambios" | "error" | "solo-lectura"> {
  const id = nodoAbiertoId(), almacN = almacenNodos();
  if (!id || !almacN || viendoEjemplo()) return "sin-cambios";
  // Si el nodo está en solo lectura, no se guarda ni se sube (CU5b)
  const nubeEstado = await almacN.nube.leer(id).catch(() => null);
  if (nubeEstado?.estado === "solo-lectura") return "solo-lectura";
  const texto = JSON.stringify(instantanea());
  if (texto === ultimoGuardado) return "sin-cambios";
  try {
    const previo = await almacN.nodos.leer(id);
    await almacN.nodos.guardar(armarNodo(id, texto, new Date(), previo));
    ultimoGuardado = texto;
    return "guardado";
  } catch {
    return "error";
  }
}

/** Cierra el nodo (ya guardado) y regresa a Práctica tal como se dejó. */
export function volverAPractica() {
  marcarNodo(null);
  ultimoGuardado = null;
  cargarGuardada();
}

/** Lo que hay en Práctica, como texto de nodo (sin tocar el lienzo). */
function textoPractica(): string | null {
  if (!nodoAbiertoId() && !viendoEjemplo()) return JSON.stringify(instantanea());
  try { const t = almacen()?.getItem(CLAVE) ?? null; return t && leerSesion(t) ? t : null; } catch { return null; }
}

/** Nodo vacío: sin elementos, con las listas del catálogo de ahora. */
function textoVacio(): string {
  const { listas } = instantanea();
  return JSON.stringify({ formato: FORMATO_SESION, datos: { buildings: {}, containers: {}, devices: {}, connections: {} }, listas });
}

/**
 * Crea un nodo vacío o con una copia de Práctica y lo abre. Práctica no
 * cambia. Devuelve el id, o null si no hay dónde guardarlo.
 */
export async function crearNodo(nombre: string, conPractica: boolean): Promise<string | null> {
  const almacN = almacenNodos();
  if (!almacN) return null;
  try {
    const existentes = (await almacN.nodos.listar()).map(n => n.nombre);
    const base = conPractica ? textoPractica() ?? textoVacio() : textoVacio();
    return await guardarNuevo(almacN.nodos, renombrarDatos(base, nombreSinRepetir(nombre, existentes)));
  } catch {
    return null;
  }
}

/** Importar en campo: el archivo se vuelve un nodo nuevo, nunca reemplaza al abierto. */
export async function importarComoNodo(texto: string): Promise<{ id: string; nombre: string } | null> {
  const almacN = almacenNodos();
  if (!almacN || texto.length > MAXIMO_ARCHIVO || !leerSesion(texto)) return null;
  try {
    const existentes = (await almacN.nodos.listar()).map(n => n.nombre);
    const crudo = JSON.parse(texto) as { datos?: { diagram?: { name?: unknown } } };
    const nombre = nombreSinRepetir(typeof crudo.datos?.diagram?.name === "string" ? crudo.datos.diagram.name : "Nodo importado", existentes);
    const id = await guardarNuevo(almacN.nodos, renombrarDatos(texto, nombre));
    return { id, nombre };
  } catch {
    return null;
  }
}

async function guardarNuevo(almacenN: AlmacenNodos, datos: string): Promise<string> {
  const id = nuevoIdNodo();
  await almacenN.guardar(armarNodo(id, datos, new Date()));
  return id;
}

export async function renombrarNodo(id: string, nombre: string): Promise<boolean> {
  const almacN = almacenNodos();
  const nodo = await almacN?.nodos.leer(id).catch(() => null);
  if (!almacN || !nodo || !nombre.trim()) return false;
  try {
    // si está abierto, el nombre se cambia también en el lienzo para que el autoguardado no lo regrese
    if (nodoAbiertoId() === id) useDataStore.getState().updateDiagramMeta({ name: nombre.trim() });
    await almacN.nodos.guardar(armarNodo(id, renombrarDatos(nodo.datos, nombre.trim()), new Date(), nodo));
    if (nodoAbiertoId() === id) ultimoGuardado = JSON.stringify(instantanea());
    return true;
  } catch {
    return false;
  }
}

/** Borra un nodo; si era el abierto, el lienzo regresa a Práctica. */
export async function borrarNodo(id: string): Promise<boolean> {
  const almacN = almacenNodos();
  if (!almacN) return false;
  try {
    await almacN.nodos.borrar(id);
    if (nodoAbiertoId() === id) volverAPractica();
    return true;
  } catch {
    return false;
  }
}

/** Descarga un nodo guardado sin abrirlo. */
export async function textoDeNodo(id: string): Promise<{ nombre: string; texto: string } | null> {
  const nodo = await almacenNodos()?.nodos.leer(id).catch(() => null);
  return nodo ? { nombre: nodo.nombre, texto: JSON.stringify(JSON.parse(nodo.datos), null, 1) } : null;
}
