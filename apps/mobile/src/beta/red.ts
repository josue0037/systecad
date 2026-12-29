// Todas las llamadas de la beta a sus funciones (/api/*) pasan por aquí. En web
// van al mismo dominio con la cookie; en la app nativa, al sitio de la beta con
// la sesión en Authorization: Bearer (ver plataforma/sesionApp.native.ts).
import { salirGoogle } from "../plataforma/googleApp";
import { BASE_BETA, esApp, guardarTokenApp, tokenApp } from "../plataforma/sesionApp";

export { esApp };

export const urlBeta = (ruta: string) => `${BASE_BETA}${ruta}`;

export function encabezadosSesion(): Record<string, string> {
  const t = tokenApp();
  return t ? { authorization: `Bearer ${t}` } : {};
}

export function pedirBeta(ruta: string, init: RequestInit = {}): Promise<Response> {
  return fetch(urlBeta(ruta), {
    credentials: "same-origin",
    ...init,
    headers: { ...(init.headers as Record<string, string> | undefined), ...encabezadosSesion() },
  });
}

const oyentes = new Set<() => void>();
/** La app nativa muestra su pantalla de entrada cuando la sesión vence o el técnico sale. */
export function alPedirEntrada(f: () => void): () => void {
  oyentes.add(f);
  return () => { oyentes.delete(f); };
}

/** Lleva a entrar de nuevo. salio: el técnico cerró sesión (web: apaga la entrada automática de Google). */
export function pedirEntrada(salio = false) {
  if (esApp) {
    guardarTokenApp(null);
    if (salio) void salirGoogle();
    oyentes.forEach(f => f());
    return;
  }
  if (typeof location !== "undefined") location.replace(salio ? "/entrar?salio=1" : "/entrar");
}

export const haySesionApp = () => !esApp || !!tokenApp();
export { guardarTokenApp };
