import { useEffect, useState } from "react";
import datos from "./novedades.json";
import { compararVersion, leerVersionPublicada, type Version, type VersionPublicada } from "./novedades-formato";
import { FORMATO_SESION } from "./sesion";

/** De la más nueva a la más vieja; el archivo lo revisa una prueba en CI. */
export const NOVEDADES = datos.versiones as Version[];
export const ACTUAL = NOVEDADES[0];
/** Commit de la publicación (Cloudflare Pages lo da en el build); "local" fuera de Pages. */
export const COMMIT = (process.env.EXPO_PUBLIC_COMMIT || "local").slice(0, 7);

/** Las versiones posteriores a la última que el técnico vio; sin registro, solo la actual. */
export function sinLeer(vista: string | null): Version[] {
  return vista ? NOVEDADES.filter(v => compararVersion(v.version, vista) > 0) : [ACTUAL];
}

/** Cada cuánto se pregunta si hay versión nueva, además de al volver a la pestaña. */
const CADA = 10 * 60 * 1000;

export interface Actualizacion {
  version: VersionPublicada;
  /** La versión nueva guarda la topología de otra forma: hay que exportarla antes de recargar. */
  pierdeSesion: boolean;
}

/**
 * Consulta /version.json al volver a la pestaña y cada 10 minutos. Si la
 * publicación es otra, devuelve sus novedades; nunca recarga sola.
 */
export function useActualizacion(): Actualizacion | null {
  const [nueva, setNueva] = useState<Actualizacion | null>(null);
  useEffect(() => {
    if (typeof window === "undefined" || typeof document === "undefined") return;
    let vivo = true;
    const revisar = async () => {
      if (document.visibilityState === "hidden") return;
      try {
        const r = await fetch("/version.json", { cache: "no-store", credentials: "same-origin", headers: { accept: "application/json" } });
        // sin sesión el servidor manda la página de entrada: no es JSON y se ignora
        if (!r.ok || !(r.headers.get("content-type") ?? "").includes("json")) return;
        const publicada = leerVersionPublicada(await r.json());
        if (!vivo || !publicada || publicada.commit.slice(0, 7) === COMMIT) return;
        setNueva({ version: publicada, pierdeSesion: publicada.formatoSesion !== FORMATO_SESION });
      } catch { /* sin red: se vuelve a intentar después */ }
    };
    revisar();
    const intervalo = setInterval(revisar, CADA);
    document.addEventListener("visibilitychange", revisar);
    return () => {
      vivo = false;
      clearInterval(intervalo);
      document.removeEventListener("visibilitychange", revisar);
    };
  }, []);
  return nueva;
}
