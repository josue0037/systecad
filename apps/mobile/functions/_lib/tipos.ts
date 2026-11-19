/** Variables de entorno de la función (Cloudflare Pages → Settings → Variables). */
export interface Entorno {
  /** ID de cliente OAuth de Google (tipo "Aplicación web"). Es público. */
  GOOGLE_CLIENT_ID?: string;
  /** Secreto para firmar la cookie de sesión (mínimo 32 caracteres). */
  SESION_SECRETO?: string;
  /** URL del Apps Script publicado como aplicación web. */
  HOJA_URL?: string;
  /** Clave compartida con el Apps Script (propiedad CLAVE del script). */
  HOJA_CLAVE?: string;
  /** Llave secreta de Turnstile. */
  TURNSTILE_SECRET?: string;
  /** Bucket R2 para los nodos de campo (binding). */
  NODOS?: unknown;
}

/**
 * Valor de una variable sin espacios ni saltos de línea en los extremos (se
 * cuelan al pegarlos en el panel de Cloudflare); vacío cuenta como faltante.
 */
export function variable(env: Entorno, clave: keyof Entorno): string | undefined {
  const valor = env[clave];
  return typeof valor === 'string' ? valor.trim() || undefined : undefined;
}

export interface Contexto {
  request: Request;
  env: Entorno;
  /** Solo en el middleware: sirve el archivo o la función que sigue. */
  next?: () => Promise<Response>;
}

export type Manejador = (contexto: Contexto) => Promise<Response>;
