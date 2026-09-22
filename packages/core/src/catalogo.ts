import { z } from 'zod';

export const ICONOS = ['router', 'network', 'radio', 'server', 'battery', 'plug', 'cable', 'shield', 'tower', 'camera', 'box'] as const;
export type TipoDato = 'IP' | 'MAC' | 'TEXTO' | 'NUMERO' | 'BOOLEAN';
export interface CampoPersonalizado {
  clave: string;
  nombre: string;
  tipoDato: TipoDato;
  esRequerido: boolean;
}

/** Custom SVGs are loaded as images through HTTPS, never inserted into the DOM. */
export function iconoValido(value: string): boolean {
  if ((ICONOS as readonly string[]).includes(value)) return true;
  try {
    const url = new URL(value);
    return url.protocol === 'https:' && !url.username && !url.password;
  } catch { return false; }
}

export function validarCampos(campos: CampoPersonalizado[], valores: Record<string, unknown>): string[] {
  const errores: string[] = [];
  for (const campo of campos) {
    const valor = valores[campo.clave];
    if (valor === undefined || valor === null || valor === '') {
      if (campo.esRequerido) errores.push(`${campo.nombre}: es requerido`);
      continue;
    }
    const valido = campo.tipoDato === 'IP' ? z.string().ip().safeParse(valor).success
      : campo.tipoDato === 'MAC' ? typeof valor === 'string' && /^([0-9a-f]{2}:){5}[0-9a-f]{2}$/i.test(valor)
      : campo.tipoDato === 'NUMERO' ? typeof valor === 'number' && Number.isFinite(valor)
      : typeof valor === 'string';
    if (!valido) errores.push(`${campo.nombre}: valor inválido (${campo.tipoDato})`);
  }
  return errores;
}
