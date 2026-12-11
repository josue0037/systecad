// Llamadas de la beta a sus funciones (/api/*). Todo lo que responde el
// servidor decide; lo que se muestra aquí es solo comodidad.
import { ACTUAL, COMMIT } from "./novedades";

export interface Pendiente { ficha: string; decision: "VALIDAR" | "RECHAZAR"; nombre: string }
/** Lo pone el servidor según la sesión (Google + pestaña Tecnicos); el nombre es el registrado para ese correo. */
export interface Usuario { correo: string; nombre: string; validador: boolean; pendientes: Pendiente[] }
export type Resultado = { ok: true } | { ok: false; mensaje: string };
export interface TopologiaCompartida { revision: number; topologia: unknown | null; autor: string; actualizado: string }

export async function leerTopologiaCompartida(): Promise<TopologiaCompartida> {
  const r = await fetch("/api/topologia", { credentials: "same-origin", headers: { accept: "application/json" }, cache: "no-store" });
  if (!r.ok) throw new Error(r.status === 401 ? "Tu sesión venció. Recarga para volver a entrar." : `No se pudo cargar el lienzo compartido (HTTP ${r.status}).`);
  return await r.json() as TopologiaCompartida;
}

export async function guardarTopologiaCompartida(revision: number, topologia: unknown): Promise<TopologiaCompartida & { conflicto?: boolean }> {
  const r = await fetch("/api/topologia", { method: "PUT", credentials: "same-origin", headers: { "content-type": "application/json", accept: "application/json" },
    body: JSON.stringify({ revision, topologia }) });
  const datos = await r.json().catch(() => ({})) as TopologiaCompartida & { error?: string; conflicto?: boolean };
  if (r.status === 409) return { ...datos, conflicto: true };
  if (!r.ok) throw new Error(datos.error ?? `No se pudo guardar (HTTP ${r.status}).`);
  return datos;
}

export async function subirFotoTopologia(data: string): Promise<{ id: string; uri: string }> {
  const r = await fetch("/api/topologia/foto", { method: "POST", credentials: "same-origin", headers: { "content-type": "application/json", accept: "application/json" }, body: JSON.stringify({ data }) });
  const resultado = await r.json().catch(() => ({})) as { id?: string; uri?: string; error?: string };
  if (!r.ok || !resultado.id || !resultado.uri) throw new Error(resultado.error ?? "No se pudo guardar la foto compartida.");
  return { id: resultado.id, uri: resultado.uri };
}

/** Sale de la primera entrada de novedades.json: ya no se escribe a mano en Cloudflare. */
export const VERSION = ACTUAL.version;

export async function pedirUsuario(): Promise<Usuario | null> {
  try {
    const r = await fetch("/api/estado", { credentials: "same-origin", headers: { accept: "application/json" } });
    // sesión vencida o correo dado de baja: de vuelta a la página de entrada
    if (r.status === 401) { irAEntrar(); return null; }
    if (!r.ok) return null;
    const datos = await r.json() as Partial<Usuario>;
    if (typeof datos.correo !== "string") return null;
    return { correo: datos.correo, nombre: typeof datos.nombre === "string" && datos.nombre ? datos.nombre : datos.correo, validador: datos.validador === true, pendientes: Array.isArray(datos.pendientes) ? datos.pendientes : [] };
  } catch {
    return null;
  }
}

export async function enviar(ruta: "/api/feedback" | "/api/validacion", cuerpo: Record<string, unknown>): Promise<Resultado> {
  try {
    const r = await fetch(ruta, {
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

function irAEntrar() {
  if (typeof location !== "undefined") location.replace("/entrar");
}

/** Cierra la sesión (borra la cookie en el servidor) y vuelve a la página de entrada. */
export async function salir() {
  try { await fetch("/api/salir", { method: "POST", credentials: "same-origin" }); } catch { /* igual se sale */ }
  irAEntrar();
}
