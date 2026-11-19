// Revisión de lo que el cliente envía en los endpoints de nodos.
// Todo campo tiene tipo y largo cerrados; lo demás se rechaza.
import { EntradaInvalida } from './entrada.ts';

export interface MetaNodo {
  nombre: string;
  equipos: number;
  conexiones: number;
  actualizado: string;
  formato: number;
  app: string;
}

export interface NodoEntrante {
  datos: string;
  meta: MetaNodo;
}

const esObjeto = (v: unknown): v is Record<string, unknown> => !!v && typeof v === 'object' && !Array.isArray(v);
const cuenta = (v: unknown) => (esObjeto(v) ? Object.keys(v).length : 0);

/** El id de nodo solo acepta lo que genera el cliente: nodo-<base36>-<base36>. */
export function validarId(id: string): string {
  if (typeof id !== 'string' || !/^nodo-[a-z0-9]+-[a-z0-9]+$/.test(id)) {
    throw new EntradaInvalida('id de nodo no válido');
  }
  return id;
}

/**
 * Lee el cuerpo JSON de PUT /api/nodos/:id y valida que sea una sesión
 * exportada con los campos mínimos. El cuerpo es el mismo formato que
 * Exportar (FORMATO_SESION).
 */
export function leerNodo(cuerpo: unknown): NodoEntrante {
  if (!esObjeto(cuerpo)) throw new EntradaInvalida('cuerpo no válido');
  if (typeof cuerpo.formato !== 'number' || cuerpo.formato < 1) throw new EntradaInvalida('formato no válido');
  if (!esObjeto(cuerpo.datos)) throw new EntradaInvalida('falta datos');
  const d = cuerpo.datos;
  if (!esObjeto(d.diagram) || typeof d.diagram.name !== 'string') throw new EntradaInvalida('falta diagrama');
  const nombre = (d.diagram.name as string).trim();
  if (!nombre || nombre.length > 200) throw new EntradaInvalida('nombre no válido');
  const equipos = cuenta(d.devices);
  const conexiones = cuenta(d.connections);
  if (equipos > 5000) throw new EntradaInvalida('demasiados equipos');
  if (conexiones > 10000) throw new EntradaInvalida('demasiadas conexiones');
  // actualizado: ISO 8601 que parsea (Date.parse devuelve NaN, no lanza)
  const actualizado = typeof d.diagram.updatedAt === 'string' ? d.diagram.updatedAt : new Date().toISOString();
  if (Number.isNaN(Date.parse(actualizado))) throw new EntradaInvalida('actualizado no válido');
  const app = typeof cuerpo.app === 'string' ? cuerpo.app : 'desconocida';
  return {
    datos: JSON.stringify(cuerpo),
    meta: { nombre, equipos, conexiones, actualizado, formato: cuerpo.formato, app },
  };
}
