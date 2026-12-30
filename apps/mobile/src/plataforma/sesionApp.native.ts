// App nativa: no hay dominio ni cookie de navegador. Las llamadas van al sitio
// de la beta con la sesión que devolvió /api/sesion-app, en Authorization: Bearer.
// El token queda en el localStorage de la app (SQLite, privado de la app).
export const esApp = true;
// Por omisión el dominio de Pages: systecad.yskrow.com no tiene registro DNS
// público (dic. 2026) y la app no lograba conectarse. Si el dominio propio se
// activa, basta poner EXPO_PUBLIC_BETA_URL en eas.json.
export const BASE_BETA = (process.env.EXPO_PUBLIC_BETA_URL || "https://systecad.pages.dev").replace(/\/+$/, "");

const CLAVE = "systecad-app-sesion";

export function tokenApp(): string | null {
  try { return localStorage.getItem(CLAVE); } catch { return null; }
}

export function guardarTokenApp(token: string | null): void {
  try { if (token) localStorage.setItem(CLAVE, token); else localStorage.removeItem(CLAVE); } catch { /* sin almacenamiento */ }
}
