import { create } from "zustand";
import { CatalogEntry, CatalogTables, ID } from "../types";
import { genId } from "../utils/id";
import type { FichaModelo } from "@compuzells/core";

interface CatalogState extends CatalogTables {
  fichas: Record<ID, FichaModelo>;
  agregarFichas: (fichas: Record<ID, FichaModelo>) => void;
  // --- helpers genéricos de lectura ---
  getDeviceTypes: (classificationId: ID) => CatalogEntry[];

  // --- altas (usadas cuando el usuario elige "Otro") ---
  addContainerType: (label: string, icon?: string) => CatalogEntry;
  addConfigFieldKey: (label: string) => CatalogEntry;
  addCableType: (label: string) => CatalogEntry;
  addProtocol: (label: string) => CatalogEntry;
  addPortType: (label: string) => CatalogEntry;

  // --- edición de icono (para que se vea mejor en el lienzo) ---
  setContainerTypeIcon: (id: ID, icon: string) => void;
}

const seedContainerTypes: CatalogEntry[] = [
  { id: "ct_torre", label: "Torre", icon: "tower" },
  { id: "ct_gabinete", label: "Gabinete", icon: "server" },
  { id: "ct_rack", label: "Rack", icon: "database" },
  { id: "ct_soporte", label: "Soporte de paneles", icon: "energy" },
];

/** Tipos de contenedor que siempre existen, aunque una sesión vieja traiga su propia lista. */
export const conTiposBase = (lista: CatalogEntry[]) =>
  [...seedContainerTypes.filter(t => !lista.some(o => o.id === t.id)), ...lista];

const seedConfigFieldKeys: CatalogEntry[] = [
  { id: "cfg_ip", label: "IP" },
  { id: "cfg_mascara", label: "Máscara" },
  { id: "cfg_gateway", label: "Gateway" },
  { id: "cfg_vlan", label: "VLAN" },
  { id: "cfg_ssid", label: "SSID" },
  { id: "cfg_clavewifi", label: "Clave WiFi" },
  { id: "cfg_dns", label: "DNS" },
];

const seedCableTypes: CatalogEntry[] = [
  { id: "cable_utp", label: "UTP" },
  { id: "cable_energia", label: "Energía" },
  { id: "cable_coaxial", label: "Coaxial" },
];

const seedProtocols: CatalogEntry[] = [
  { id: "proto_stp", label: "STP" },
  { id: "proto_rstp", label: "RSTP" },
  { id: "proto_mstp", label: "MSTP" },
  { id: "proto_lacp", label: "LACP" },
];

const seedPortTypes: CatalogEntry[] = [
  { id: "pt_utp", label: "UTP" },
  { id: "pt_iec", label: "IEC" },
];

export const useCatalogStore = create<CatalogState>()(
    (set, get) => ({
      containerTypes: seedContainerTypes,
      classifications: [],
      deviceTypesByClassification: {},
      configFieldKeys: seedConfigFieldKeys,
      cableTypes: seedCableTypes,
      protocols: seedProtocols,
      portTypes: seedPortTypes,
      fichas: {},
      agregarFichas: (fichas) => set((s) => ({ fichas: { ...s.fichas, ...fichas } })),

      getDeviceTypes: (classificationId) =>
        get().deviceTypesByClassification[classificationId] ?? [],

      addContainerType: (label, icon) => {
        const entry: CatalogEntry = { id: genId("ct"), label, icon: icon ?? "package", isCustom: true };
        set((s) => ({ containerTypes: [...s.containerTypes, entry] }));
        return entry;
      },
      addConfigFieldKey: (label) => {
        const entry: CatalogEntry = { id: genId("cfg"), label, isCustom: true };
        set((s) => ({ configFieldKeys: [...s.configFieldKeys, entry] }));
        return entry;
      },
      addCableType: (label) => {
        const entry: CatalogEntry = { id: genId("cable"), label, isCustom: true };
        set((s) => ({ cableTypes: [...s.cableTypes, entry] }));
        return entry;
      },
      addProtocol: (label) => {
        const entry: CatalogEntry = { id: genId("proto"), label, isCustom: true };
        set((s) => ({ protocols: [...s.protocols, entry] }));
        return entry;
      },
      addPortType: (label) => {
        const entry: CatalogEntry = { id: genId("pt"), label, isCustom: true };
        set((s) => ({ portTypes: [...s.portTypes, entry] }));
        return entry;
      },

      setContainerTypeIcon: (id, icon) =>
        set((s) => ({
          containerTypes: s.containerTypes.map((c) => (c.id === id ? { ...c, icon } : c)),
        })),
    })
);
