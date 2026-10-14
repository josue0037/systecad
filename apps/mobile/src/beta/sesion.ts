import { useCatalogStore } from "../topology-app/store/catalogStore";
import { useDataStore } from "../topology-app/store/dataStore";
import type { CatalogEntry } from "../topology-app/types";
import { catalogoBeta } from "./catalogo";

/** Sube cuando cambie la forma de lo guardado; una sesión de otro formato se descarta. */
export const FORMATO_SESION = 1;
const CLAVE = "systecad-beta-sesion";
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

/**
 * Lo guardado es del navegador del técnico y cualquiera puede editarlo: se
 * revisa pieza por pieza y lo que no encaja se descarta en lugar de romper el lienzo.
 */
export function leerSesion(texto: string | null): { datos: Partial<Datos>; listas: Partial<Record<typeof LISTAS[number], CatalogEntry[]>> } | null {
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
  const diagram = esObjeto(d.diagram) && esTexto(d.diagram.id) && esTexto(d.diagram.name) ? d.diagram : undefined;
  const listasCrudas = esObjeto(crudo.listas) ? crudo.listas : {};
  const listas = Object.fromEntries(LISTAS.map(k => [k, listaValida(listasCrudas[k])]).filter(([, v]) => v));
  return {
    datos: { ...(diagram ? { diagram: diagram as unknown as Datos["diagram"] } : {}),
      buildings: buildings as unknown as Datos["buildings"], containers: conFotos(containers) as unknown as Datos["containers"],
      devices: conFotos(devices) as unknown as Datos["devices"], connections: connections as unknown as Datos["connections"] },
    listas,
  };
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
  try {
    s.setItem(CLAVE, JSON.stringify(instantanea()));
    return true;
  } catch {
    return false;
  }
}

/** Carga el catálogo empaquetado y, si hay, la topología guardada en esta pestaña. */
export function iniciarSesion(): { restaurada: boolean; almacenamiento: boolean } {
  useCatalogStore.setState({
    classifications: catalogoBeta.classifications,
    deviceTypesByClassification: catalogoBeta.deviceTypesByClassification,
    fichas: catalogoBeta.fichas,
  });
  useDataStore.setState({ deviceModels: catalogoBeta.deviceModels });
  const s = almacen();
  let previa: ReturnType<typeof leerSesion> = null;
  try { previa = leerSesion(s?.getItem(CLAVE) ?? null); } catch { previa = null; }
  if (previa) {
    useDataStore.setState(previa.datos);
    useCatalogStore.setState(previa.listas);
  }
  return { restaurada: !!previa, almacenamiento: !!s };
}

/** Botón Limpiar: vacía el lienzo y lo guardado en la pestaña. */
export function limpiarSesion() {
  try { almacen()?.removeItem(CLAVE); } catch { /* sin almacenamiento: basta con vaciar el lienzo */ }
  useDataStore.setState({ buildings: {}, containers: {}, devices: {}, connections: {} });
}
