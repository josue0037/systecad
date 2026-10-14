import type { FichaModelo } from "@compuzells/core";
import { catalogoBeta, esBeta } from "../beta/catalogo";
import { apiFetch } from "./api";

/** Ficha técnica de un modelo: en la beta sale del catálogo empaquetado; en la app, de la API. */
export async function obtenerFicha(modelId: string): Promise<unknown> {
  if (esBeta) return catalogoBeta.fichas[modelId] ?? null;
  const { ficha } = await apiFetch<{ ficha: unknown }>(`/catalogo-general/modelos/${encodeURIComponent(modelId)}/ficha`);
  return ficha;
}

/** Fichas de varios modelos a la vez. */
export async function obtenerFichas(modelIds: string[]): Promise<Record<string, FichaModelo>> {
  if (esBeta) return Object.fromEntries(modelIds.filter(id => catalogoBeta.fichas[id]).map(id => [id, catalogoBeta.fichas[id]]));
  if (!modelIds.length) return {};
  return apiFetch<Record<string, FichaModelo>>(`/catalogo-general/fichas?modelos=${modelIds.map(encodeURIComponent).join(",")}`);
}
