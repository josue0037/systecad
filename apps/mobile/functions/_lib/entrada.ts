// Revisión de lo que manda el navegador. Todo campo tiene tipo y largo
// cerrados; lo demás se rechaza.
import catalogo from '../../src/beta/catalogo-beta.json' with { type: 'json' };

export const MAX_CUERPO = 64 * 1024;
export const TIPOS_FEEDBACK = ['error', 'sugerencia', 'falta-equipo', 'ficha-incorrecta'] as const;
export const DECISIONES = ['VALIDAR', 'RECHAZAR'] as const;

const modelos = (catalogo as { deviceModels: Record<string, { fichaEstado?: string }> }).deviceModels;
export const estadoFicha = (slug: string) => modelos[slug]?.fichaEstado;

export class EntradaInvalida extends Error {}

type Objeto = Record<string, unknown>;
const esObjeto = (v: unknown): v is Objeto => !!v && typeof v === 'object' && !Array.isArray(v);

function texto(o: Objeto, campo: string, max: number, requerido: boolean): string | undefined {
  const v = o[campo];
  if (v === undefined || v === null || v === '') {
    if (requerido) throw new EntradaInvalida(`falta ${campo}`);
    return undefined;
  }
  if (typeof v !== 'string') throw new EntradaInvalida(`${campo} debe ser texto`);
  // fuera caracteres de control salvo salto de línea y tabulador
  const limpio = v.replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, '').trim();
  if (requerido && !limpio) throw new EntradaInvalida(`falta ${campo}`);
  if (limpio.length > max) throw new EntradaInvalida(`${campo} pasa de ${max} caracteres`);
  return limpio || undefined;
}

function uno<T extends string>(o: Objeto, campo: string, opciones: readonly T[]): T {
  const v = o[campo];
  if (typeof v !== 'string' || !(opciones as readonly string[]).includes(v)) throw new EntradaInvalida(`${campo} no válido`);
  return v as T;
}

function ficha(o: Objeto, requerida: boolean): string | undefined {
  const slug = texto(o, 'ficha', 120, requerida);
  if (slug && !modelos[slug]) throw new EntradaInvalida('esa ficha no está en el catálogo');
  return slug;
}

// El nombre no se acepta del navegador: lo pone la hoja según el correo de la sesión.
const comunes = (o: Objeto) => ({
  version: texto(o, 'version', 40, false) ?? 'desconocida',
  turnstile: texto(o, 'turnstile', 4096, false),
});

export function leerFeedback(cuerpo: unknown) {
  if (!esObjeto(cuerpo)) throw new EntradaInvalida('cuerpo no válido');
  const topologia = cuerpo.topologia;
  if (topologia !== undefined && !esObjeto(topologia)) throw new EntradaInvalida('topología no válida');
  return {
    ...comunes(cuerpo),
    tipo: uno(cuerpo, 'tipo', TIPOS_FEEDBACK),
    texto: texto(cuerpo, 'texto', 2000, true)!,
    ficha: ficha(cuerpo, false),
    pantalla: texto(cuerpo, 'pantalla', 40, false),
    dispositivo: texto(cuerpo, 'dispositivo', 300, false),
    // la topología se guarda como texto para reproducir el caso; nunca se interpreta
    topologia: topologia === undefined ? undefined : JSON.stringify(topologia).slice(0, 40000),
  };
}

export function leerValidacion(cuerpo: unknown) {
  if (!esObjeto(cuerpo)) throw new EntradaInvalida('cuerpo no válido');
  const decision = uno(cuerpo, 'decision', DECISIONES);
  const datos = { ...comunes(cuerpo), ficha: ficha(cuerpo, true)!, decision, motivo: texto(cuerpo, 'motivo', 1000, decision === 'RECHAZAR') };
  if (estadoFicha(datos.ficha) !== 'EN_REVISION') throw new EntradaInvalida('esa ficha no está en revisión');
  return datos;
}

/**
 * Google Sheets interpreta como fórmula lo que empieza con = + - @ o tabulador.
 * Se antepone un apóstrofo para que siempre quede como texto.
 */
export function celda(valor: string | undefined): string {
  if (!valor) return '';
  return /^[=+\-@\t\r]/.test(valor) ? `'${valor}` : valor;
}
