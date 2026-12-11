import type { Posicion } from "@compuzells/core";

export type ID = string;

/** Entrada genérica de una tabla catálogo (para evitar redundancia cuando el
 * usuario elige "Otro" y escribe un valor libre: ese valor se guarda aquí
 * y aparece disponible la próxima vez). */
export interface CatalogEntry {
  id: ID;
  label: string;
  icon?: string; // nombre de icono; valores legados se convierten al renderizar
  isCustom?: boolean; // true si fue creado por el usuario vía "Otro"
}

export interface Photo {
  id: ID;
  uri: string;
}

export type DeviceStatus = "operativo" | "mantenimiento" | "falla" | "retirado";
export type DiagramStatus = "operativo" | "mantenimiento" | "falla";

/** Edificio: contenedor de más alto nivel. Puede tener contenedores y
 * dispositivos directamente. */
export interface Building {
  id: ID;
  name: string;
  location?: string; // lat,long como texto libre o dirección corta
  address?: string;
  indications?: string;
  photo?: string;
  x: number;
  y: number;
}

/** Contenedor físico (torre, gabinete, etc.) que vive dentro de un edificio
 * o suelto en el lienzo. Solo puede contener dispositivos. */
export interface Container {
  id: ID;
  buildingId?: ID;
  name: string;
  inventoryNumber?: string;
  typeId: ID; // referencia a catálogo containerTypes
  /** Estructura con que se dibuja a escala (id de ESTRUCTURAS); si falta, la de su tipo. */
  estructura?: string;
  observations?: string;
  photos: Photo[];
  x: number;
  y: number;
}

/** Atributos COMPARTIDOS de un dispositivo (viven en el catálogo global y
 * se reutilizan entre instancias del mismo modelo). */
export interface DeviceModel {
  id: ID;
  name: string;
  classificationId: ID; // catálogo classifications
  typeId: ID; // catálogo deviceTypes (depende de classificationId)
  brand?: string;
  model?: string;
  factorySpecs?: {
    ports?: string;
    voltage?: string;
    [key: string]: string | undefined;
  };
  icon?: string;
  manualUrl?: string;
  photo?: string;
  slug?: string;
  specifications?: string[];
  source?: string;
  mvp?: boolean;
  fichaEstado?: 'BORRADOR' | 'EN_REVISION' | 'VALIDADA' | 'RECHAZADA';
  fichaVersion?: number;
  /** fecha en que la ficha se agregó al catálogo; lleva "Nuevo" hasta que el técnico la ve */
  nuevaDesde?: string;
}

/** Documentación en campo: un puerto, borne o cable que no funciona o que se dejó sin usar a propósito. */
export type EstadoMarca = "no-funciona" | "deshabilitado";
export interface Marca {
  estado: EstadoMarca;
  /** Uno de la lista según el tipo de puerto o cable, o el texto de "Otro". */
  motivo?: string;
  nota?: string;
  medicion?: { valor: number; unidad: "V" | "dBm" };
  /** ISO, se pone sola al marcar */
  fecha: string;
  autor?: string;
}

export interface DeviceConfigField {
  key: string; // etiqueta del campo (IP, Mascara, ... o personalizado)
  value: string;
}

/** Puerto físico de un dispositivo: a dónde se conectan los cables.
 *  p. ej. nombre "conexion1", número "1", tipo "UTP" (catálogo portTypes). */
export interface DevicePort {
  id: ID;
  name: string;
  number?: string;
  typeId: ID; // catálogo portTypes (UTP, IEC u otro)
}

/** Atributos ÚNICOS de una instancia física de dispositivo colocada en el
 * lienzo. Apunta a un DeviceModel para los atributos compartidos. */
export interface DeviceInstance {
  id: ID;
  modelId: ID;
  ajustes?: Record<string, string>;
  containerId?: ID;
  buildingId?: ID; // solo si está directo en un edificio (sin contenedor)
  serialNumber?: string;
  locationNote?: string;
  observations?: string;
  notes?: string;
  photos: Photo[];
  status: DeviceStatus;
  config: DeviceConfigField[];
  ports?: DevicePort[];
  /** Lugar dentro de su contenedor a escala real (U, altura o x/y en la placa). Se acomoda solo al entrar. */
  montaje?: Posicion;
  /** Puertos y bornes marcados en campo; clave = id del puerto (en un jack, su polo +). */
  puertosEstado?: Record<string, Marca>;
  /** Último cambio de `status` hecho a mano: cuándo, quién y por qué. */
  estadoCambio?: { motivo?: string; fecha: string; autor?: string };
  x: number;
  y: number;
}

/** Atributos compartidos de un tipo de conexión, reutilizables. */
export interface ConnectionKind {
  id: ID;
  label: string;
}

export interface Connection {
  id: ID;
  photos?: Photo[];
  name?: string;
  cableTypeId: ID; // catálogo cableTypes
  color?: string;
  protocolId?: ID; // catálogo protocols
  sourceDeviceId: ID;
  sourcePort?: string;
  targetDeviceId: ID;
  targetPort?: string;
  physicalLabel?: string;
  /** Cuándo se dibujó (ms): el "!" avisa si se conectó fuera del orden del manual. */
  creadoEn?: number;
  /** true si el técnico eligió el color porque en sitio el cable no es el de la norma. */
  colorManual?: boolean;
  /** Cable marcado en campo: sigue dibujado, pero el análisis lo trata como desconectado. */
  estado?: Marca;
}

/** El diagrama de topología es la "hoja" completa: agrupa todo lo que hay
 * en el lienzo y tiene sus propios metadatos (nombre, ubicación, estado). */
export interface TopologyDiagram {
  id: ID;
  name: string;
  lat?: string;
  lng?: string;
  address?: string;
  operativeStatus: DiagramStatus;
  manualStatusOverride?: DiagramStatus; // si el usuario fuerza mantenimiento manualmente
}

/** Todas las tablas catálogo que alimentan los selects con opción "Otro". */
export interface CatalogTables {
  containerTypes: CatalogEntry[];
  classifications: CatalogEntry[];
  deviceTypesByClassification: Record<ID, CatalogEntry[]>;
  configFieldKeys: CatalogEntry[];
  cableTypes: CatalogEntry[];
  protocols: CatalogEntry[];
  portTypes: CatalogEntry[];
}

export type AddMenuTarget =
  | { kind: "container"; x: number; y: number; buildingId?: ID }
  | { kind: "device"; x: number; y: number; buildingId?: ID; containerId?: ID }
  | { kind: "building"; x: number; y: number };
