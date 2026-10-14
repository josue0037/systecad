// Llamadas de la beta a sus funciones (/api/*). Todo lo que responde el
// servidor decide; lo que se muestra aquí es solo comodidad.

export interface Pendiente { ficha: string; decision: "VALIDAR" | "RECHAZAR"; nombre: string }
export interface Usuario { correo: string; validador: boolean; pendientes: Pendiente[] }
export type Resultado = { ok: true } | { ok: false; mensaje: string };

export const VERSION = process.env.EXPO_PUBLIC_VERSION ?? "local";
const CLAVE_NOMBRE = "systecad-beta-nombre";

export async function pedirUsuario(): Promise<Usuario | null> {
  try {
    const r = await fetch("/api/estado", { credentials: "same-origin", headers: { accept: "application/json" } });
    if (!r.ok) return null;
    const datos = await r.json() as Partial<Usuario>;
    if (typeof datos.correo !== "string") return null;
    return { correo: datos.correo, validador: datos.validador === true, pendientes: Array.isArray(datos.pendientes) ? datos.pendientes : [] };
  } catch {
    return null;
  }
}

/** Nombre que Access trae de Google; con código por correo no viene y se pregunta. */
export async function nombreDeAccess(): Promise<string | undefined> {
  try {
    const r = await fetch("/cdn-cgi/access/get-identity", { credentials: "same-origin" });
    if (!r.ok) return undefined;
    const datos = await r.json() as { name?: unknown };
    return typeof datos.name === "string" && datos.name.trim() ? datos.name.trim().slice(0, 80) : undefined;
  } catch {
    return undefined;
  }
}

export async function enviar(ruta: "/api/feedback" | "/api/validacion", cuerpo: Record<string, unknown>): Promise<Resultado> {
  try {
    const r = await fetch(ruta, {
      method: "POST",
      credentials: "same-origin",
      headers: { "content-type": "application/json", accept: "application/json" },
      body: JSON.stringify({ ...cuerpo, version: VERSION }),
    });
    if (r.ok) return { ok: true };
    const datos = await r.json().catch(() => ({})) as { error?: unknown };
    return { ok: false, mensaje: typeof datos.error === "string" ? datos.error : `No se pudo enviar (HTTP ${r.status}).` };
  } catch {
    // con la sesión de Access vencida la petición termina en la pantalla de login
    return { ok: false, mensaje: "No hubo respuesta del servidor. Si tu sesión venció, recarga la página." };
  }
}

export function leerNombre(): string {
  try { return localStorage.getItem(CLAVE_NOMBRE) ?? ""; } catch { return ""; }
}

export function guardarNombre(nombre: string) {
  try { localStorage.setItem(CLAVE_NOMBRE, nombre.trim().slice(0, 80)); } catch { /* sin almacenamiento: se vuelve a preguntar */ }
}
