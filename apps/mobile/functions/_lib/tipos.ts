/** Variables de entorno de la función (Cloudflare Pages → Settings → Variables). */
export interface Entorno {
  /** Equipo de Zero Trust, p. ej. `compuzells.cloudflareaccess.com`. */
  ACCESS_TEAM_DOMAIN?: string;
  /** "Application Audience (AUD) Tag" de la aplicación de Access de la beta. */
  ACCESS_AUD?: string;
  /** URL del Apps Script publicado como aplicación web. */
  HOJA_URL?: string;
  /** Clave compartida con el Apps Script (propiedad CLAVE del script). */
  HOJA_CLAVE?: string;
  /** Llave secreta de Turnstile. */
  TURNSTILE_SECRET?: string;
}

export interface Contexto {
  request: Request;
  env: Entorno;
}

export type Manejador = (contexto: Contexto) => Promise<Response>;
