// Formato de novedades.json: lo usan la app, el build (version.json) y las pruebas.
// Sin dependencias de React para poder probarlo con node --test.

export type TipoCambio = "nuevo" | "mejora" | "correccion";
export interface Cambio { tipo: TipoCambio; texto: string }
/** Una publicación: título → resumen → detalle (lo que se abre con "Ver más detalle"). */
export interface Version { version: string; fecha: string; titulo: string; resumen: string; detalle: Cambio[] }

/** Lo que el build publica en /version.json para que una pestaña abierta sepa que hay versión nueva. */
export interface VersionPublicada extends Version { commit: string; formatoSesion: number }

const TIPOS: TipoCambio[] = ["nuevo", "mejora", "correccion"];
const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const textoLleno = (v: unknown, maximo: number) => typeof v === "string" && v.trim().length > 0 && v.length <= maximo;

/** "0.5.0" → [0, 5, 0]; null si no es una versión x.y.z. */
export function partes(version: string): number[] | null {
  const m = /^(\d+)\.(\d+)\.(\d+)$/.exec(version);
  return m ? m.slice(1).map(Number) : null;
}

/** Negativo si a es anterior a b, 0 si son iguales, positivo si a es posterior. Lo que no es x.y.z cuenta como anterior a todo. */
export function compararVersion(a: string, b: string): number {
  const pa = partes(a), pb = partes(b);
  if (!pa || !pb) return (pa ? 1 : 0) - (pb ? 1 : 0);
  for (let i = 0; i < 3; i++) if (pa[i] !== pb[i]) return pa[i] - pb[i];
  return 0;
}

function revisarVersion(v: unknown, donde: string): string[] {
  if (!esObjeto(v)) return [`${donde}: no es un objeto`];
  const errores: string[] = [];
  if (typeof v.version !== "string" || !partes(v.version)) errores.push(`${donde}: version debe ser x.y.z`);
  if (typeof v.fecha !== "string" || !/^\d{4}-\d{2}-\d{2}$/.test(v.fecha) || Number.isNaN(Date.parse(v.fecha))) errores.push(`${donde}: fecha debe ser AAAA-MM-DD`);
  if (!textoLleno(v.titulo, 80)) errores.push(`${donde}: titulo vacío o de más de 80 caracteres`);
  if (!textoLleno(v.resumen, 300)) errores.push(`${donde}: resumen vacío o de más de 300 caracteres`);
  if (!Array.isArray(v.detalle) || v.detalle.length === 0) errores.push(`${donde}: detalle debe tener al menos un cambio`);
  else v.detalle.forEach((c, i) => {
    if (!esObjeto(c) || !TIPOS.includes(c.tipo as TipoCambio) || !textoLleno(c.texto, 400))
      errores.push(`${donde}, detalle ${i + 1}: tipo (${TIPOS.join(", ")}) y texto de hasta 400 caracteres`);
  });
  return errores;
}

/** Errores del archivo completo: cada versión bien formada, de la más nueva a la más vieja y sin repetir. */
export function revisarNovedades(datos: unknown): string[] {
  if (!esObjeto(datos) || !Array.isArray(datos.versiones) || datos.versiones.length === 0) return ["versiones debe ser una lista con al menos una versión"];
  const lista = datos.versiones as unknown[];
  const errores = lista.flatMap((v, i) => revisarVersion(v, `versión ${i + 1}`));
  if (errores.length) return errores;
  const versiones = lista as Version[];
  for (let i = 1; i < versiones.length; i++) {
    const [nueva, vieja] = [versiones[i - 1], versiones[i]];
    if (compararVersion(nueva.version, vieja.version) <= 0) errores.push(`${nueva.version} debe ser mayor que ${vieja.version} (la más nueva va primero)`);
    if (nueva.fecha < vieja.fecha) errores.push(`${nueva.version} tiene fecha anterior a ${vieja.version}`);
  }
  return errores;
}

/** Lo que llega de /version.json se revisa antes de mostrarlo: puede venir de otra versión del código. */
export function leerVersionPublicada(datos: unknown): VersionPublicada | null {
  if (!esObjeto(datos) || revisarVersion(datos, "version.json").length) return null;
  if (typeof datos.commit !== "string" || !datos.commit || typeof datos.formatoSesion !== "number") return null;
  return datos as unknown as VersionPublicada;
}
