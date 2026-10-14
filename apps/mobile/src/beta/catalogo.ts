import type { FichaModelo } from "@compuzells/core";
import type { CatalogEntry, DeviceModel, ID } from "../topology-app/types";
import datos from "./catalogo-beta.json";

/** La beta web publica solo el lienzo con el catálogo empaquetado: sin API ni BD. */
export const esBeta = process.env.EXPO_PUBLIC_MODO === "beta";

export interface ModeloBeta extends DeviceModel {
  generico?: boolean;
  validadoPor?: string;
  validadoEn?: string;
  motivoRechazo?: string;
}

export interface CatalogoBeta {
  formato: number;
  deviceModels: Record<ID, ModeloBeta>;
  classifications: CatalogEntry[];
  deviceTypesByClassification: Record<ID, CatalogEntry[]>;
  fichas: Record<ID, FichaModelo>;
}

// Generado por `pnpm --filter @compuzells/db catalogo:beta` desde las fichas del repo.
export const catalogoBeta = datos as unknown as CatalogoBeta;
