import { create } from "zustand";
import { CatalogEntry, CatalogTables, ID } from "../types";
import { genId } from "../utils/id";

interface CatalogState extends CatalogTables {
  // --- helpers genéricos de lectura ---
  getDeviceTypes: (classificationId: ID) => CatalogEntry[];

  // --- altas (usadas cuando el usuario elige "Otro") ---
  addContainerType: (label: string, icon?: string) => CatalogEntry;
  addClassification: (label: string, icon?: string) => CatalogEntry;
  addDeviceType: (classificationId: ID, label: string, icon?: string) => CatalogEntry;
  addConfigFieldKey: (label: string) => CatalogEntry;
  addCableType: (label: string) => CatalogEntry;
  addProtocol: (label: string) => CatalogEntry;
  addPortType: (label: string) => CatalogEntry;

  // --- edición de icono (para que se vea mejor en el lienzo) ---
  setClassificationIcon: (id: ID, icon: string) => void;
  setDeviceTypeIcon: (classificationId: ID, id: ID, icon: string) => void;
  setContainerTypeIcon: (id: ID, icon: string) => void;
}

const seedClassifications: CatalogEntry[] = [
  { id: "cls_energia", label: "Energía", icon: "energy" },
  { id: "cls_radiorf", label: "Radio RF", icon: "radio" },
  { id: "cls_redactiva", label: "Red activa", icon: "network" },
  { id: "cls_conexion", label: "Conexión", icon: "cable" },
];

const seedDeviceTypesByClassification: Record<ID, CatalogEntry[]> = {
  cls_energia: [
    { id: "typ_bateria", label: "Batería", icon: "battery" },
    { id: "typ_fuente", label: "Fuente", icon: "battery" },
    { id: "typ_regulador", label: "Regulador", icon: "wrench" },
    { id: "typ_ups", label: "UPS", icon: "battery" },
  ],
  cls_radiorf: [
    { id: "typ_antena", label: "Antena", icon: "radio" },
    { id: "typ_radiobase", label: "Radio base", icon: "radio" },
  ],
  cls_redactiva: [
    { id: "typ_switch", label: "Switch", icon: "network" },
    { id: "typ_router", label: "Router", icon: "router" },
    { id: "typ_ap", label: "Access Point", icon: "wifi" },
  ],
  cls_conexion: [
    { id: "typ_patchpanel", label: "Patch Panel", icon: "cable" },
    { id: "typ_roseta", label: "Roseta", icon: "cable" },
  ],
};

const seedContainerTypes: CatalogEntry[] = [
  { id: "ct_torre", label: "Torre", icon: "tower" },
  { id: "ct_gabinete", label: "Gabinete", icon: "server" },
];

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
      classifications: seedClassifications,
      deviceTypesByClassification: seedDeviceTypesByClassification,
      configFieldKeys: seedConfigFieldKeys,
      cableTypes: seedCableTypes,
      protocols: seedProtocols,
      portTypes: seedPortTypes,

      getDeviceTypes: (classificationId) =>
        get().deviceTypesByClassification[classificationId] ?? [],

      addContainerType: (label, icon) => {
        const entry: CatalogEntry = { id: genId("ct"), label, icon: icon ?? "package", isCustom: true };
        set((s) => ({ containerTypes: [...s.containerTypes, entry] }));
        return entry;
      },
      addClassification: (label, icon) => {
        const entry: CatalogEntry = { id: genId("cls"), label, icon: icon ?? "wrench", isCustom: true };
        set((s) => ({
          classifications: [...s.classifications, entry],
          deviceTypesByClassification: { ...s.deviceTypesByClassification, [entry.id]: [] },
        }));
        return entry;
      },
      addDeviceType: (classificationId, label, icon) => {
        const entry: CatalogEntry = { id: genId("typ"), label, icon: icon ?? "wrench", isCustom: true };
        set((s) => ({
          deviceTypesByClassification: {
            ...s.deviceTypesByClassification,
            [classificationId]: [...(s.deviceTypesByClassification[classificationId] ?? []), entry],
          },
        }));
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

      setClassificationIcon: (id, icon) =>
        set((s) => ({
          classifications: s.classifications.map((c) => (c.id === id ? { ...c, icon } : c)),
        })),
      setDeviceTypeIcon: (classificationId, id, icon) =>
        set((s) => ({
          deviceTypesByClassification: {
            ...s.deviceTypesByClassification,
            [classificationId]: (s.deviceTypesByClassification[classificationId] ?? []).map((t) =>
              t.id === id ? { ...t, icon } : t
            ),
          },
        })),
      setContainerTypeIcon: (id, icon) =>
        set((s) => ({
          containerTypes: s.containerTypes.map((c) => (c.id === id ? { ...c, icon } : c)),
        })),
    })
);
