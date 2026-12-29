// Llamadas de la beta a sus funciones (/api/*). Todo lo que responde el
// servidor decide; lo que se muestra aquí es solo comodidad.
import { ACTUAL, COMMIT } from "./novedades";
import { pedirBeta, pedirEntrada } from "./red";
import { borrarTodoSinConexion, guardarCopia, hayRed, leerCopia } from "./sinConexion";

export interface Pendiente { ficha: string; decision: "VALIDAR" | "RECHAZAR"; nombre: string }
/** Lo pone el servidor según la sesión (Google + lista de técnicos del servidor); el nombre es el registrado para ese correo. */
export interface Usuario { correo: string; nombre: string; validador: boolean; pendientes: Pendiente[] }
export type Resultado = { ok: true } | { ok: false; mensaje: string };
export interface TopologiaCompartida { revision: number; topologia: unknown | null; autor: string; actualizado: string }

export async function leerTopologiaCompartida(): Promise<TopologiaCompartida> {
  const r = await pedirBeta("/api/topologia", { credentials: "same-origin", headers: { accept: "application/json" }, cache: "no-store" });
  if (!r.ok) {
    const datos = await r.json().catch(() => ({})) as { error?: string };
    throw new Error(r.status === 401 ? "Tu sesión venció. Recarga para volver a entrar." : datos.error ?? `No se pudo cargar el lienzo compartido (HTTP ${r.status}).`);
  }
  return await r.json() as TopologiaCompartida;
}

export async function guardarTopologiaCompartida(revision: number, topologia: unknown): Promise<TopologiaCompartida & { conflicto?: boolean }> {
  const r = await pedirBeta("/api/topologia", { method: "PUT", credentials: "same-origin", headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ revision, topologia }) });
  const datos = await r.json().catch(() => ({})) as TopologiaCompartida & { error?: string; conflicto?: boolean };
  if (r.status === 409) return { ...datos, conflicto: true };
  if (!r.ok) throw new Error(datos.error ?? `No se pudo guardar (HTTP ${r.status}).`);
  return datos;
}

/** Sale de la primera entrada de novedades.json: ya no se escribe a mano en Cloudflare. */
export const VERSION = ACTUAL.version;

/** El último usuario que contestó el servidor: sin internet la beta sigue sabiendo quién es (nombre y si valida). */
const CLAVE_USUARIO = "systecad-beta-usuario";
function usuarioGuardado(): Usuario | null {
  try { const t = localStorage.getItem(CLAVE_USUARIO); return t ? JSON.parse(t) as Usuario : null; } catch { return null; }
}
export function olvidarUsuario() { try { localStorage.removeItem(CLAVE_USUARIO); } catch { /* sin almacenamiento */ } }

export async function pedirUsuario(): Promise<Usuario | null> {
  try {
    const r = await pedirBeta("/api/estado", { credentials: "same-origin", headers: { accept: "application/json" } });
    // sesión vencida o correo dado de baja: de vuelta a la página de entrada
    if (r.status === 401) { olvidarUsuario(); irAEntrar(); return null; }
    if (!r.ok) return usuarioGuardado();
    const datos = await r.json() as Partial<Usuario>;
    if (typeof datos.correo !== "string") return null;
    const usuario = { correo: datos.correo, nombre: typeof datos.nombre === "string" && datos.nombre ? datos.nombre : datos.correo, validador: datos.validador === true, pendientes: Array.isArray(datos.pendientes) ? datos.pendientes : [] };
    try { localStorage.setItem(CLAVE_USUARIO, JSON.stringify({ ...usuario, pendientes: [] })); } catch { /* sin almacenamiento */ }
    return usuario;
  } catch {
    return usuarioGuardado();
  }
}

export async function enviar(ruta: "/api/feedback" | "/api/validacion", cuerpo: Record<string, unknown>): Promise<Resultado> {
  try {
    const r = await pedirBeta(ruta, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ ...cuerpo, version: `${VERSION} · ${COMMIT}` }),
    });
    if (r.ok) return { ok: true };
    if (r.status === 401) return { ok: false, mensaje: "Tu sesión venció. Copia tu texto y recarga la página para volver a entrar." };
    const datos = await r.json().catch(() => ({})) as { error?: unknown };
    return { ok: false, mensaje: typeof datos.error === "string" ? datos.error : `No se pudo enviar (HTTP ${r.status}).` };
  } catch {
    return { ok: false, mensaje: "No hubo respuesta del servidor. Revisa tu conexión e intenta de nuevo." };
  }
}

// web: a la página /entrar (?salio=1 apaga la entrada automática de Google); app nativa: a su pantalla de entrada
const irAEntrar = (salio = false) => pedirEntrada(salio);

/** Cierra la sesión (borra la cookie en el servidor) y vuelve a la página de entrada. */
export async function salir() {
  try { await pedirBeta("/api/salir", { method: "POST", credentials: "same-origin" }); } catch { /* igual se sale */ }
  olvidarUsuario();
  await borrarTodoSinConexion();
  irAEntrar(true);
}

// ---------- Nodos compartidos (servidor propio) ----------

export interface NodoCompartidoResumen {
  id: string; nombre: string; version: number; visibilidad: "todos" | "restringido"; actualizado: string;
  resumen: string; equipos: number; conexiones: number; aprobadoNombre: string;
  /** Por revisar (validador) o solicitudes propias en revisión (técnico). */
  pendientes?: number;
}
export interface VersionCompartida {
  nodo: { id: string; nombre: string; versionActual: number; visibilidad: string };
  version: { numero: number; resumen: string; propuestoNombre: string; aprobadoNombre: string; fecha: string; datos: string; origen?: OrigenVersion; restauraDe?: number | null };
}
/**
 * "sin-servidor": la beta todavía no tiene servidor propio; la sección no se muestra.
 * copia: sin internet se respondió con lo último que se leyó (fecha ISO de esa lectura).
 * sinRed: no hubo respuesta (sin internet o el servidor no contestó): lo que se mandaba puede esperar en la cola.
 * sesion: la sesión venció (solo con { sinRedirigir }: la cola no saca al técnico de lo que está haciendo).
 */
export type Respuesta<T> = { ok: true; datos: T; copia?: string } | { ok: false; mensaje: string; sinServidor?: boolean; sinRed?: boolean; sesion?: boolean };

/** Lo que se lee de los nodos compartidos se guarda para verlo sin internet. */
const guardable = (ruta: string) => ruta.startsWith("/api/nodos");
/** En la torre la señal va y viene: una lectura que tarda más que esto usa la copia. */
const ESPERA_LECTURA_MS = 12000;
const SIN_RED = "No hay internet. Revisa tu conexión e intenta de nuevo.";

export async function pedirJson<T>(ruta: string, cuerpo?: unknown, opciones: { sinRedirigir?: boolean; sinCopia?: boolean } = {}): Promise<Respuesta<T>> {
  const lectura = cuerpo === undefined;
  const conCopia = lectura && guardable(ruta) && !opciones.sinCopia;
  const usarCopia = async (): Promise<Respuesta<T>> => {
    const c = conCopia ? await leerCopia<T>(ruta) : null;
    return c ? { ok: true, datos: c.datos, copia: c.fecha } : { ok: false, mensaje: SIN_RED, sinRed: true };
  };
  if (!hayRed()) return usarCopia();
  const control = typeof AbortController === "undefined" ? null : new AbortController();
  const reloj = lectura && control ? setTimeout(() => control.abort(), ESPERA_LECTURA_MS) : null;
  try {
    const r = await pedirBeta(ruta, {
      method: lectura ? "GET" : "POST",
      credentials: "same-origin",
      headers: { accept: "application/json", ...(lectura ? {} : { "content-type": "application/json" }) },
      body: lectura ? undefined : JSON.stringify(cuerpo),
      signal: control?.signal,
    });
    if (r.status === 401) {
      if (!opciones.sinRedirigir) irAEntrar();
      return { ok: false, mensaje: "Tu sesión venció.", sesion: true };
    }
    // el túnel o el servidor caídos se tratan como sin internet: se ve la copia y lo enviado espera
    if (r.status === 502 || r.status === 504 || r.status === 522 || r.status === 530) {
      if (!lectura) return { ok: false, mensaje: "El servidor no contestó. Se intentará de nuevo.", sinRed: true };
      const copia = await usarCopia();
      if (copia.ok) return copia;
    }
    const datos = await r.json().catch(() => null) as (T & { error?: unknown }) | null;
    if (r.ok && datos) {
      if (conCopia) {
        void guardarCopia(ruta, datos);
        // la versión actual de un nodo también es "la versión N": así se puede comparar sin internet
        const v = (datos as { version?: { numero?: unknown } }).version?.numero;
        if (/^\/api\/nodos\/[^/]+$/.test(ruta) && typeof v === "number") void guardarCopia(`${ruta}/versiones/${v}`, datos);
      }
      return { ok: true, datos };
    }
    const mensaje = datos && typeof datos.error === "string" ? datos.error : `No se pudo completar (HTTP ${r.status}).`;
    return { ok: false, mensaje, sinServidor: r.status === 503 };
  } catch {
    return usarCopia();
  } finally {
    if (reloj) clearTimeout(reloj);
  }
}

/** Solo le llegan a un validador: nodos que alguien archivó (repetidos, de prueba…). */
export interface NodoArchivado { id: string; nombre: string; version: number; archivado: string; archivadoNombre: string; motivo: string }
export const listarCompartidos = () => pedirJson<{ nodos: NodoCompartidoResumen[]; archivados?: NodoArchivado[] }>("/api/nodos");
/** Solo validadores: ocultar un nodo para todos sin borrarlo, y traerlo de vuelta. */
export const archivarNodo = (id: string, motivo: string) => pedirJson<Record<string, never>>(`/api/nodos/${encodeURIComponent(id)}/archivar`, { motivo });
export const recuperarNodo = (id: string) => pedirJson<Record<string, never>>(`/api/nodos/${encodeURIComponent(id)}/recuperar`, {});
export const leerCompartido = (id: string) => pedirJson<VersionCompartida>(`/api/nodos/${encodeURIComponent(id)}`);
/** Solo un validador: sube un nodo de Mis nodos como versión 1 (el servidor lo revisa). */
export const compartirNodo = (datos: string) => pedirJson<{ id: string; version: number }>("/api/nodos", { datos });

// ── Avisos de un nodo compartido: reportes (foto obligatoria) y observaciones ──
export type TipoAviso = "reporte" | "observacion";
export type MotivoReporte = "roto" | "fuera-de-lugar" | "distinto-a-foto" | "otro";
export type ObjetivoAviso = "equipo" | "contenedor" | "edificio" | "cable";
export interface Aviso {
  id: string; version: number; tipo: TipoAviso; motivo: MotivoReporte | null;
  objetivoTipo: ObjetivoAviso | null; objetivoId: string | null; objetivoNombre: string | null;
  texto: string; autorNombre: string; fecha: string; fotos: string[]; puedeDescartar: boolean;
}
export interface NuevoAviso {
  version: number; tipo: TipoAviso; motivo?: MotivoReporte;
  objetivoTipo?: ObjetivoAviso; objetivoId?: string; objetivoNombre?: string;
  texto: string; fotos: string[];
}
export const listarAvisos = (nodo: string) => pedirJson<{ avisos: Aviso[] }>(`/api/nodos/${encodeURIComponent(nodo)}/avisos`);
export const publicarAviso = (nodo: string, aviso: NuevoAviso) => pedirJson<{ id: string }>(`/api/nodos/${encodeURIComponent(nodo)}/avisos`, aviso);
export const descartarAviso = (nodo: string, aviso: string) =>
  pedirJson<Record<string, never>>(`/api/nodos/${encodeURIComponent(nodo)}/avisos/${encodeURIComponent(aviso)}/descartar`, {});

/** Las fotos no cambian: se guardan en memoria mientras la pestaña siga abierta. */
const fotosLeidas = new Map<string, Promise<string | null>>();
export function leerFoto(id: string): Promise<string | null> {
  let p = fotosLeidas.get(id);
  if (!p) {
    p = pedirJson<{ uri: string }>(`/api/nodos/fotos/${encodeURIComponent(id)}`).then(r => r.ok ? r.datos.uri : null);
    p.then(uri => { if (!uri) fotosLeidas.delete(id); });
    fotosLeidas.set(id, p);
  }
  return p;
}

// ── Propuestas de cambio: el técnico manda su copia editada; un validador la aprueba o la rechaza ──
export type EstadoPropuesta = "pendiente" | "aprobada" | "rechazada" | "retirada";
export interface PropuestaResumen {
  id: string; base: number; texto: string; resumen: string; autorNombre: string; fecha: string;
  estado: EstadoPropuesta; motivo: string | null; revisadoNombre: string | null; versionCreada: number | null;
  fotos: string[]; mia: boolean; puedeRevisar: boolean;
}
const rutaPropuestas = (nodo: string) => `/api/nodos/${encodeURIComponent(nodo)}/propuestas`;
export const listarPropuestas = (nodo: string) => pedirJson<{ propuestas: PropuestaResumen[] }>(rutaPropuestas(nodo));
export const leerPropuesta = (nodo: string, id: string) =>
  pedirJson<{ propuesta: PropuestaResumen & { datos: string } }>(`${rutaPropuestas(nodo)}/${encodeURIComponent(id)}`);
export const mandarPropuesta = (nodo: string, p: { base: number; datos: string; texto: string; fotos: string[] }) =>
  pedirJson<{ id: string }>(rutaPropuestas(nodo), p);
export const aprobarPropuesta = (nodo: string, id: string) =>
  pedirJson<{ version: number }>(`${rutaPropuestas(nodo)}/${encodeURIComponent(id)}/aprobar`, {});
export const rechazarPropuesta = (nodo: string, id: string, motivo: string) =>
  pedirJson<Record<string, never>>(`${rutaPropuestas(nodo)}/${encodeURIComponent(id)}/rechazar`, { motivo });
export const retirarPropuesta = (nodo: string, id: string) =>
  pedirJson<Record<string, never>>(`${rutaPropuestas(nodo)}/${encodeURIComponent(id)}/retirar`, {});
/** Una versión anterior (para comparar una propuesta con su base). */
/** De dónde salió una versión: la primera, una solicitud aprobada, un cambio directo de un validador o una restauración. */
export type OrigenVersion = "inicial" | "propuesta" | "directo" | "restauracion";
export interface VersionResumen {
  numero: number; resumen: string; equipos: number; conexiones: number; propuestoNombre: string; aprobadoNombre: string; fecha: string;
  origen: OrigenVersion; restauraDe: number | null;
}
export const listarVersiones = (nodo: string) => pedirJson<{ versiones: VersionResumen[] }>(`/api/nodos/${encodeURIComponent(nodo)}/versiones`);
/** Solo validadores: publica el borrador sin revisión ni fotos. */
export const publicarDirecto = (nodo: string, p: { base: number; datos: string; texto: string }) =>
  pedirJson<{ version: number }>(`/api/nodos/${encodeURIComponent(nodo)}/publicar`, p);
/** Solo validadores: vuelve a publicar una versión anterior como la siguiente. */
export const restaurarVersion = (nodo: string, numero: number, motivo: string) =>
  pedirJson<{ version: number }>(`/api/nodos/${encodeURIComponent(nodo)}/versiones/${numero}/restaurar`, { motivo });
export const leerVersionCompartida = (nodo: string, numero: number) =>
  pedirJson<VersionCompartida>(`/api/nodos/${encodeURIComponent(nodo)}/versiones/${numero}`);
