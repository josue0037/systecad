// Abstracción del almacenamiento en Cloudflare R2 para los nodos de campo.
// Cada técnico tiene su carpeta (SHA-256 del correo) y hasta 100 nodos (N3).
import { FalloInterno } from './http.ts';
import type { Entorno } from './tipos.ts';
import type { NodoEntrante } from './nodosEntrada.ts';

// ---------- Errores específicos de nube ----------

/** 409: la versión en R2 no coincide con la esperada. */
export class VersionDistinta extends Error {
  readonly version: string;
  readonly actualizado: string;
  constructor(version: string, actualizado: string) {
    super('Versión distinta en la nube');
    this.version = version;
    this.actualizado = actualizado;
  }
}

/** 410: el nodo fue borrado desde otro equipo. */
export class NodoBorrado extends Error {
  readonly fecha: string;
  constructor(fecha: string) {
    super('Nodo borrado desde otro equipo');
    this.fecha = fecha;
  }
}

/** 409: el técnico ya tiene 100 nodos (N3). */
export class TopeNodos extends Error {
  constructor() { super('Llegaste al límite de 100 nodos en la nube.'); }
}

/** 404: no se encontró el nodo. */
export class NoEncontrado extends Error {
  constructor() { super('Nodo no encontrado en la nube.'); }
}

// ---------- Claves ----------

/** SHA-256 del correo normalizado (minúsculas, sin espacios). Es la única función que arma la carpeta. */
export async function carpetaDe(correo: string): Promise<string> {
  const normalizado = correo.trim().toLowerCase();
  const texto = new TextEncoder().encode(normalizado);
  const hash = await crypto.subtle.digest('SHA-256', texto);
  return Array.from(new Uint8Array(hash)).map(b => b.toString(16).padStart(2, '0')).join('');
}

/** Clave del nodo activo en R2: t/<carpeta>/<id>.json */
export function claveNodo(carpeta: string, id: string): string {
  return `t/${carpeta}/${id}.json`;
}

/** Clave en papelera: papelera/<carpeta>/<id>.json */
export function claveTumba(carpeta: string, id: string): string {
  return `papelera/${carpeta}/${id}.json`;
}

// ---------- Cubo R2 (interfaz mínima) ----------

export interface ObjetoR2 {
  key: string;
  httpEtag: string;
  customMetadata?: Record<string, string>;
}

export interface CuboR2 {
  get(clave: string): Promise<Response>;
  head(clave: string): Promise<Response>;
  put(clave: string, cuerpo: string, opciones?: Record<string, unknown>): Promise<{ etag: string }>;
  list(opciones?: { prefix?: string }): Promise<{ objects: ObjetoR2[] }>;
  delete(clave: string): Promise<void>;
}

// ---------- AlmacenNube (interfaz) ----------

export interface ResumenNube {
  id: string;
  etag: string;
  nombre: string;
  equipos: number;
  conexiones: number;
  actualizado: string;
  app: string;
}

export interface ObjetoNodo extends ResumenNube {
  datos: string;
}

export interface AlmacenNube {
  listar(carpeta: string): Promise<ResumenNube[]>;
  leer(carpeta: string, id: string): Promise<ObjetoNodo>;
  escribir(carpeta: string, id: string, entrante: NodoEntrante, versionEsperada: string | null, restaurar: boolean): Promise<string>;
  mandarAPapelera(carpeta: string, id: string, versionEsperada: string | null): Promise<void>;
}

// ---------- Implementación R2 ----------

const TOPE_NODOS = 100;

function customMetadata(entrante: NodoEntrante): Record<string, string> {
  return {
    nombre: entrante.meta.nombre,
    equipos: String(entrante.meta.equipos),
    conexiones: String(entrante.meta.conexiones),
    actualizado: entrante.meta.actualizado,
    formato: String(entrante.meta.formato),
    app: entrante.meta.app,
  };
}

function leerMetadata(responseHeaders: Headers): Partial<ResumenNube> {
  const meta: Partial<ResumenNube> = {};
  const leer = (k: string) => responseHeaders.get(`cf-meta-${k}`);
  const n = leer('nombre');
  if (n) meta.nombre = n;
  const eq = leer('equipos');
  if (eq) meta.equipos = parseInt(eq, 10);
  const cx = leer('conexiones');
  if (cx) meta.conexiones = parseInt(cx, 10);
  const act = leer('actualizado');
  if (act) meta.actualizado = act;
  const a = leer('app');
  if (a) meta.app = a;
  return meta;
}

export function crearAlmacenNubeR2(env: Entorno): AlmacenNube | null {
  const cubo = env.NODOS;
  if (!cubo) return null;

  // Typing: Cloudflare env types the binding as R2Bucket but we use a minimal interface
  const r2 = cubo as unknown as CuboR2;

  return {
    async listar(carpeta: string): Promise<ResumenNube[]> {
      const prefijo = `t/${carpeta}/`;
      const resultado = await r2.list({ prefix: prefijo });
      const nodos: ResumenNube[] = [];
      for (const obj of resultado.objects) {
        const partes = obj.key.split('/');
        const id = partes[partes.length - 1]?.replace('.json', '') ?? '';
        if (!id) continue;
        const meta: Partial<ResumenNube> = {};
        // customMetadata está en el objeto R2
        const cm = obj.customMetadata as Record<string, string> | undefined;
        if (cm) {
          meta.nombre = cm.nombre;
          meta.equipos = cm.equipos ? parseInt(cm.equipos, 10) : 0;
          meta.conexiones = cm.conexiones ? parseInt(cm.conexiones, 10) : 0;
          meta.actualizado = cm.actualizado ?? '';
          meta.app = cm.app ?? '';
        }
        nodos.push({ id, etag: obj.httpEtag, ...meta } as ResumenNube);
      }
      return nodos;
    },

    async leer(carpeta: string, id: string): Promise<ObjetoNodo> {
      const clave = claveNodo(carpeta, id);
      const obj = await (r2 as any).get(clave);
      if (!obj) throw new NoEncontrado();
      const datos = await obj.text();
      const cm = obj.customMetadata as Record<string, string> | undefined;
      const meta: Partial<ResumenNube> = {};
      if (cm) {
        meta.nombre = cm.nombre;
        meta.equipos = cm.equipos ? parseInt(cm.equipos, 10) : 0;
        meta.conexiones = cm.conexiones ? parseInt(cm.conexiones, 10) : 0;
        meta.actualizado = cm.actualizado ?? '';
        meta.app = cm.app ?? '';
      }
      return { id, etag: obj.httpEtag, datos, ...meta } as ObjetoNodo;
    },

    async escribir(
      carpeta: string, id: string, entrante: NodoEntrante,
      versionEsperada: string | null, restaurar: boolean,
    ): Promise<string> {
      const clave = claveNodo(carpeta, id);
      const tumba = claveTumba(carpeta, id);

      // Si hay algo en papelera y no es una restauración, el nodo fue borrado
      if (!restaurar) {
        const tumbaObj = await (r2 as any).head(tumba);
        if (tumbaObj) {
          const cm = tumbaObj.customMetadata as Record<string, string> | undefined;
          throw new NodoBorrado(cm?.borrado ?? new Date().toISOString());
        }
      }

      // Si es nuevo, verificar el tope
      if (!versionEsperada) {
        const existentes = await this.listar(carpeta);
        if (existentes.length >= TOPE_NODOS) throw new TopeNodos();
      }

      // Si es restauración, quitar de papelera primero
      if (restaurar) {
        try { await r2.delete(tumba); } catch { /* ya no está */ }
      }

      // PUT con If-Match si hay versión esperada
      const putOpciones: Record<string, unknown> = {
        customMetadata: customMetadata(entrante),
        httpMetadata: { contentType: 'application/json' },
      };
      if (versionEsperada) {
        // R2: onlyIf etag matches
        putOpciones.onlyIf = { etagMatches: versionEsperada };
      }

      const resultado = await r2.put(clave, entrante.datos, putOpciones);
      if (!resultado) {
        // El PUT con onlyIf falló → versión distinta
        const head = await (r2 as any).head(clave);
        if (head) {
          const cm = head.customMetadata as Record<string, string> | undefined;
          throw new VersionDistinta(head.httpEtag, cm?.actualizado ?? '');
        }
        throw new FalloInterno('N2', 'PUT sin respuesta');
      }
      return resultado.etag;
    },

    async mandarAPapelera(carpeta: string, id: string, versionEsperada: string | null): Promise<void> {
      const clave = claveNodo(carpeta, id);
      const tumba = claveTumba(carpeta, id);

      // Leer el objeto actual para verificar versión y guardar metadato
      const obj = await (r2 as any).head(clave);
      if (!obj) throw new NoEncontrado();

      if (versionEsperada && obj.httpEtag !== versionEsperada) {
        const cm = obj.customMetadata as Record<string, string> | undefined;
        throw new VersionDistinta(obj.httpEtag, cm?.actualizado ?? '');
      }

      // Mover a papelera con metadato de borrado
      const cuerpo = await (r2 as any).get(clave);
      const datos = cuerpo ? await cuerpo.text() : '';
      await r2.put(tumba, datos, {
        customMetadata: { borrado: new Date().toISOString() },
        httpMetadata: { contentType: 'application/json' },
      });
      await r2.delete(clave);
    },
  };
}

// ---------- Implementación en memoria (pruebas) ----------

export function crearAlmacenNubeMemoria(): AlmacenNube {
  const activos = new Map<string, { datos: string; etag: string; meta: Record<string, string> }>();
  const papelera = new Map<string, { datos: string; borrado: string }>();
  let contador = 0;

  return {
    async listar(carpeta: string): Promise<ResumenNube[]> {
      const prefijo = `${carpeta}/`;
      const nodos: ResumenNube[] = [];
      for (const [clave, val] of activos) {
        if (clave.startsWith(prefijo)) {
          const id = clave.split('/').pop()?.replace('.json', '') ?? '';
          nodos.push({
            id, etag: val.etag,
            nombre: val.meta.nombre ?? '',
            equipos: parseInt(val.meta.equipos ?? '0', 10),
            conexiones: parseInt(val.meta.conexiones ?? '0', 10),
            actualizado: val.meta.actualizado ?? '',
            app: val.meta.app ?? '',
          });
        }
      }
      return nodos;
    },

    async leer(carpeta: string, id: string): Promise<ObjetoNodo> {
      const clave = `${carpeta}/${id}.json`;
      const val = activos.get(clave);
      if (!val) throw new NoEncontrado();
      return {
        id, etag: val.etag, datos: val.datos,
        nombre: val.meta.nombre ?? '',
        equipos: parseInt(val.meta.equipos ?? '0', 10),
        conexiones: parseInt(val.meta.conexiones ?? '0', 10),
        actualizado: val.meta.actualizado ?? '',
        app: val.meta.app ?? '',
      };
    },

    async escribir(
      carpeta: string, id: string, entrante: NodoEntrante,
      versionEsperada: string | null, restaurar: boolean,
    ): Promise<string> {
      const clave = `${carpeta}/${id}.json`;
      const tumba = `papelera/${clave}`;

      if (!restaurar && papelera.has(tumba)) {
        throw new NodoBorrado(papelera.get(tumba)!.borrado);
      }

      if (!versionEsperada) {
        const existentes = await this.listar(carpeta);
        if (existentes.length >= TOPE_NODOS) throw new TopeNodos();
      }

      if (restaurar) papelera.delete(tumba);

      const existente = activos.get(clave);
      if (versionEsperada && existente && existente.etag !== versionEsperada) {
        throw new VersionDistinta(existente.etag, existente.meta.actualizado ?? '');
      }

      contador++;
      const etag = `v${contador}`;
      activos.set(clave, {
        datos: entrante.datos,
        etag,
        meta: customMetadata(entrante),
      });
      return etag;
    },

    async mandarAPapelera(carpeta: string, id: string, versionEsperada: string | null): Promise<void> {
      const clave = `${carpeta}/${id}.json`;
      const tumba = `papelera/${clave}`;
      const existente = activos.get(clave);
      if (!existente) throw new NoEncontrado();

      if (versionEsperada && existente.etag !== versionEsperada) {
        throw new VersionDistinta(existente.etag, existente.meta.actualizado ?? '');
      }

      papelera.set(tumba, { datos: existente.datos, borrado: new Date().toISOString() });
      activos.delete(clave);
    },
  };
}
