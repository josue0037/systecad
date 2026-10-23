import { z } from 'zod';
import type { Conector, ModoPoe, Polaridad, Quimica, Rol, Sentido } from './reglas/tipos';

const texto = z.string().trim().min(1);
const magnitud = z.enum(['vocEntrada', 'voltajeBateria', 'potenciaCarga', 'poeEntradaV', 'rssi', 'voltajeEntrada', 'voltajeCA']);
export type Magnitud = z.infer<typeof magnitud>;

const conector: z.ZodType<Conector> = z.object({
  familia: z.enum(['MC4', 'TERMINAL', 'AC', 'RJ45', 'DC-JACK', 'SFP', 'SC', 'LC', 'RP-SMA', 'N', 'USB', 'FUSION']),
  genero: z.enum(['macho', 'hembra']).optional(),
  tipo: texto.optional(),
});

const quimica: z.ZodType<Quimica> = z.enum(['AGM', 'GEL', 'LiFePO4']);
const polaridad: z.ZodType<Polaridad> = z.enum(['+', '-']);
const sentido: z.ZodType<Sentido> = z.enum(['entrada', 'salida', 'bidireccional']);
const modoPoe: z.ZodType<ModoPoe> = z.enum(['pasivo-24', 'pasivo-48', 'pasivo-56', 'af', 'at', 'bt']);
const rol: z.ZodType<Rol> = z.enum(['panel-fv', 'controlador-mppt', 'bateria', 'inversor', 'cargador', 'carga',
  'radio', 'router', 'switch', 'inyector-poe', 'antena', 'fibra', 'infraestructura',
  'linea-ca', 'linea-cd', 'toma', 'eliminador', 'inyector-fuente', 'convertidor-cd']);

export type Condicion =
  | { conectado: string }
  | { magnitud: Magnitud; op: '<' | '<=' | '>' | '>='; valor: number }
  | { todas: Condicion[] }
  | { alguna: Condicion[] }
  | { no: Condicion };

export interface Efecto {
  led?: Record<string, string>;
  pantalla?: string;
  alarma?: { nivel: 'AVISO' | 'BLOQUEO'; mensaje: string };
  salida?: Record<string, boolean>;
}

const condicion: z.ZodType<Condicion> = z.lazy(() => z.union([
  z.object({ conectado: texto }).strict(),
  z.object({ magnitud, op: z.enum(['<', '<=', '>', '>=']), valor: z.number().finite() }).strict(),
  z.object({ todas: z.array(condicion) }).strict(),
  z.object({ alguna: z.array(condicion) }).strict(),
  z.object({ no: condicion }).strict(),
]));

const efecto: z.ZodType<Efecto> = z.object({
  led: z.record(texto).optional(),
  pantalla: z.string().optional(),
  alarma: z.object({ nivel: z.enum(['AVISO', 'BLOQUEO']), mensaje: texto }).optional(),
  salida: z.record(z.boolean()).optional(),
});

const puerto = z.object({
  id: z.string().regex(/^[a-z0-9]+(-[a-z0-9]+)*$/),
  nombre: texto,
  tipo: z.enum(['FV', 'bateria', 'carga-cd', 'ac', 'datos', 'poe-in', 'poe-out', 'sfp', 'fibra', 'rf']),
  conector,
  sentido: sentido.optional(),
  polaridad: polaridad.optional(),
  v: z.union([z.number().finite(), z.array(z.number().finite()).min(1)]).optional(),
  vmax: z.number().finite().optional(),
  voc: z.number().finite().optional(),
  imax: z.number().finite().optional(),
  ajusteV: texto.optional(),
  ajusteImax: texto.optional(),
  quimicas: z.array(quimica).optional(),
  poe: z.union([modoPoe, z.array(modoPoe).min(1), z.literal('pasivo')]).optional(),
  poeDe: z.array(texto).optional(),
  banda: texto.optional(),
  pulido: z.enum(['UPC', 'APC']).optional(),
  protocolo: texto.optional(),
  nota: texto.optional(),
});

const ajuste = z.object({
  id: texto,
  nombre: texto,
  defecto: texto,
  opciones: z.array(z.object({ valor: texto, etiqueta: texto, quimicas: z.array(quimica).optional() }).strict()).min(1),
  puertos: z.array(texto).optional(),
}).strict().superRefine((item, ctx) => {
  if (!item.opciones.some(opcion => opcion.valor === item.defecto)) {
    ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['defecto'], message: 'El valor de fábrica debe estar en las opciones' });
  }
});
export type Ajuste = z.infer<typeof ajuste>;

const disposicion = z.object({
  caras: z.array(z.object({
    id: z.enum(['frente', 'abajo', 'arriba', 'izq', 'der']),
    puertos: z.array(texto),
  }).strict()).min(1),
  leds: z.object({ posicion: z.enum(['fila', 'columna-izq', 'arriba']) }).strict().optional(),
  colorCarcasa: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  /** Batería: color de la tapa cuando no es el de fábrica de su química. */
  colorTapa: z.string().regex(/^#[0-9a-fA-F]{6}$/).optional(),
  silueta: z.enum(['caja', 'antenas', 'plato', 'panel', 'rejilla', 'rack', 'cable', 'manijas']).optional(),
  contactosCa: z.union([z.literal(1), z.literal(2)]).optional(),
  foto: texto,
}).strict();

const peligro = z.enum(['corto', 'sobrecarga', 'polaridad', 'voltaje-fv', 'laser', 'descarga']);
export type Peligro = z.infer<typeof peligro>;
const pasosConFuente = z.object({ pasos: z.array(texto).min(1), fuente: texto }).strict();

/** Lo que dice el manual del proveedor sobre cómo instalar el equipo; cada dato lleva su fuente. */
const instalacion = z.object({
  /** Grupos de puertos en el orden en que se conectan en campo. */
  ordenConexion: z.array(z.array(texto).min(1)).min(1).optional(),
  /** Para desconectar se sigue el orden inverso. */
  ordenDesconexion: z.literal('inverso').optional(),
  fuenteOrden: texto.optional(),
  fusible: z.object({
    puertos: z.array(texto).min(1),
    factor: z.tuple([z.number().positive(), z.number().positive()]),
    distanciaMaxMm: z.number().positive().optional(),
    fuente: texto,
  }).strict().optional(),
  encendido: pasosConFuente.optional(),
  apagado: pasosConFuente.optional(),
  notas: z.array(z.object({
    fase: z.enum(['preparar', 'conectar', 'energizar', 'desconectar']),
    texto,
    porQue: texto.optional(),
    peligro: peligro.optional(),
    fuente: texto,
  }).strict()).optional(),
}).strict();
export type Instalacion = z.infer<typeof instalacion>;

export const FichaModeloSchema = z.object({
  id: texto,
  modelo: texto,
  marca: texto.optional(),
  sigla: texto,
  vista: z.enum(['panel-fv', 'controlador-mppt', 'bateria', 'inversor', 'cargador', 'radio-cpe', 'radio-base', 'router', 'switch', 'inyector-poe', 'olt', 'odf', 'onu', 'modulo-sfp', 'splitter', 'cierre', 'antena', 'carga', 'linea-ca', 'linea-cd', 'toma', 'eliminador', 'inyector-fuente', 'convertidor-cd']),
  rol,
  potenciaW: z.number().finite().positive().optional(),
  quimica: quimica.optional(),
  ajustes: z.array(ajuste).optional(),
  rf: z.object({
    protocolo: texto,
    modo: z.enum(['AP', 'SM', 'AP/SM']),
    frecuenciaMHz: z.tuple([z.number().finite(), z.number().finite()]),
    anchosMHz: z.array(z.number().finite()).optional(),
    antena: z.enum(['integrada', 'conectorizada']),
    gananciaDbi: z.number().finite().optional(),
    potenciaMaxDbm: z.number().finite().optional(),
    maxSuscriptores: z.number().int().nonnegative().optional(),
    compatibleCon: z.array(texto).optional(),
  }).strict().optional(),
  fidelidad: z.object({ fuente: texto, versionHw: texto.optional(), validadoPor: texto.optional(), fecha: texto.optional() }),
  frente: z.object({
    pantalla: z.boolean(),
    leds: z.array(z.object({ id: texto, nombre: texto, colores: z.array(texto) })),
    botones: z.array(texto),
    disposicion: disposicion.optional(),
  }),
  puertos: z.array(puerto),
  estados: z.array(z.object({ si: condicion, entonces: efecto })),
  instalacion: instalacion.optional(),
}).superRefine((ficha, ctx) => {
  const ids = new Set<string>();
  for (const [indice, item] of ficha.puertos.entries()) {
    if (ids.has(item.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['puertos', indice, 'id'], message: 'ID de puerto duplicado' });
    ids.add(item.id);
    if (item.tipo === 'poe-in' && (item.poe === 'pasivo' || item.poeDe)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['puertos', indice, 'poe'], message: 'Entrada PoE: declara uno o varios modos aceptados, sin poeDe' });
    }
    if (item.tipo === 'poe-out' && (Array.isArray(item.poe) || (item.poeDe && item.poe !== 'pasivo'))) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['puertos', indice, 'poe'], message: 'Salida PoE: declara un solo modo; poeDe requiere pasivo' });
    }
    if (item.tipo !== 'poe-in' && item.tipo !== 'poe-out' && (item.poe || item.poeDe)) {
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['puertos', indice, 'poe'], message: 'PoE solo se declara en puertos poe-in o poe-out' });
    }
  }
  if (ficha.frente.disposicion) {
    const vistos = new Set<string>();
    for (const [caraIndice, cara] of ficha.frente.disposicion.caras.entries()) {
      for (const [grupoIndice, grupo] of cara.puertos.entries()) {
        for (const puertoId of grupo.split('|')) {
          const path = ['frente', 'disposicion', 'caras', caraIndice, 'puertos', grupoIndice];
          if (!ids.has(puertoId)) ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: `Puerto inexistente: ${puertoId}` });
          if (vistos.has(puertoId)) ctx.addIssue({ code: z.ZodIssueCode.custom, path, message: `Puerto repetido: ${puertoId}` });
          vistos.add(puertoId);
        }
      }
    }
    for (const puertoId of ids) {
      if (!vistos.has(puertoId)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['frente', 'disposicion'], message: `Falta el puerto: ${puertoId}` });
    }
  }
  const { ordenConexion = [], fusible } = ficha.instalacion ?? {};
  for (const [grupoIndice, grupo] of ordenConexion.entries()) {
    for (const puertoId of grupo) {
      if (!ids.has(puertoId)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['instalacion', 'ordenConexion', grupoIndice], message: `Puerto inexistente: ${puertoId}` });
    }
  }
  for (const puertoId of fusible?.puertos ?? []) {
    if (!ids.has(puertoId)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['instalacion', 'fusible', 'puertos'], message: `Puerto inexistente: ${puertoId}` });
  }
  const ajustesIds = new Set<string>();
  for (const [indice, item] of (ficha.ajustes ?? []).entries()) {
    if (ajustesIds.has(item.id)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ajustes', indice, 'id'], message: 'ID de ajuste duplicado' });
    ajustesIds.add(item.id);
    for (const puertoId of item.puertos ?? []) {
      if (!ids.has(puertoId)) ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['ajustes', indice, 'puertos'], message: `Puerto de ajuste inexistente: ${puertoId}` });
    }
  }
  for (const [indice, item] of ficha.puertos.entries()) {
    for (const clave of ['ajusteV', 'ajusteImax'] as const) {
      const referencia = item[clave];
      if (referencia && !ajustesIds.has(referencia)) {
        ctx.addIssue({ code: z.ZodIssueCode.custom, path: ['puertos', indice, clave], message: `Ajuste inexistente: ${referencia}` });
      }
    }
  }
});

export type FichaModelo = z.infer<typeof FichaModeloSchema>;

export interface ContextoEstado {
  conectados: ReadonlySet<string>;
  magnitudes: Partial<Record<Magnitud, number>>;
}

export function cumpleCondicion(si: Condicion, ctx: ContextoEstado): boolean {
  if ('conectado' in si) return ctx.conectados.has(si.conectado);
  if ('magnitud' in si) {
    const valor = ctx.magnitudes[si.magnitud];
    if (valor === undefined || !Number.isFinite(valor)) return false;
    switch (si.op) {
      case '<': return valor < si.valor;
      case '<=': return valor <= si.valor;
      case '>': return valor > si.valor;
      case '>=': return valor >= si.valor;
    }
  }
  if ('todas' in si) return si.todas.every(item => cumpleCondicion(item, ctx));
  if ('alguna' in si) return si.alguna.some(item => cumpleCondicion(item, ctx));
  return !cumpleCondicion(si.no, ctx);
}

export function evaluarEstados(ficha: FichaModelo, ctx: ContextoEstado) {
  const leds: Record<string, string> = {};
  const salidas: Record<string, boolean> = {};
  const alarmas: NonNullable<Efecto['alarma']>[] = [];
  let pantalla: string | undefined;
  for (const estado of ficha.estados) {
    if (!cumpleCondicion(estado.si, ctx)) continue;
    Object.assign(leds, estado.entonces.led);
    Object.assign(salidas, estado.entonces.salida);
    if (estado.entonces.pantalla !== undefined) {
      pantalla = estado.entonces.pantalla.replace(/\{(vocEntrada|voltajeBateria|potenciaCarga|poeEntradaV|rssi|voltajeEntrada|voltajeCA)\}/g, (texto, clave: Magnitud) => {
        const valor = ctx.magnitudes[clave];
        return valor === undefined || !Number.isFinite(valor) ? texto : valor.toFixed(1);
      });
    }
    if (estado.entonces.alarma) alarmas.push(estado.entonces.alarma);
  }
  return { leds, pantalla, alarmas, salidas };
}
