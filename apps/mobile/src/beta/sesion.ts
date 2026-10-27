import { ESTRUCTURAS } from "@compuzells/core";
import { conTiposBase, useCatalogStore } from "../topology-app/store/catalogStore";
import { useDataStore } from "../topology-app/store/dataStore";
import type { CatalogEntry } from "../topology-app/types";
import { catalogoBeta } from "./catalogo";
import { armarEjemplo } from "./ejemplo";
import { alLienzoVisible } from "../topology-app/utils/posiciones";
import { esHex } from "../topology-app/utils/colorCable";

/** Sube cuando cambie la forma de lo guardado; una sesión de otro formato se descarta. */
export const FORMATO_SESION = 1;
const CLAVE = "systecad-beta-sesion";
/** Marca que la pestaña está viendo el ejemplo; la topología del técnico se queda intacta en CLAVE. */
const CLAVE_EJEMPLO = "systecad-beta-ejemplo";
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
  const devicesRevisados = sinCampoInvalido(devices, "montaje", montajeValido);
  // un color a mano tiene que ser un código #RRGGBB; si no, el cable vuelve al color de su tipo
  const connectionsRevisadas = sinCampoInvalido(sinCampoInvalido(connections, "color", esTexto), "colorManual",
    v => typeof v === "boolean");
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
  const previa = cargarGuardada();
  return { restaurada: !!previa, almacenamiento: !!s, recuperados: previa?.recuperados ?? 0 };
}

/** Pone en el lienzo la topología guardada en la pestaña, o lo deja vacío si no hay. */
function cargarGuardada(): ReturnType<typeof leerSesion> {
  let previa: ReturnType<typeof leerSesion> = null;
  try { previa = leerSesion(almacen()?.getItem(CLAVE) ?? null); } catch { previa = null; }
  useDataStore.setState(previa?.datos ?? { buildings: {}, containers: {}, devices: {}, connections: {} });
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

/** Sale del ejemplo y regresa la topología del técnico tal como la dejó. */
export function cerrarEjemplo() {
  try { almacen()?.removeItem(CLAVE_EJEMPLO); } catch { /* sin almacenamiento: igual se recarga lo guardado */ }
  cargarGuardada();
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
  useDataStore.setState({ buildings: {}, containers: {}, devices: {}, connections: {}, ...archivo.datos });
  useCatalogStore.setState(archivo.listas);
  escribirSesion();
  return { recuperados: archivo.recuperados };
}
