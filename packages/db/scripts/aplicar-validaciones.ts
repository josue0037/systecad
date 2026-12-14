// Pasa las validaciones que los técnicos hicieron en la beta (servidor propio)
// a estado-fichas.json. Lo corre la acción "Validaciones de la beta", que abre
// un PR con el cambio para que Josue lo revise.
// Uso:
//   tsx scripts/aplicar-validaciones.ts --salida <carpeta>   escribe estado-fichas.json, cuerpo-pr.md y filas.json
//   tsx scripts/aplicar-validaciones.ts --marcar <url-del-pr> --filas <filas.json>
// Lee del servidor propio (SERVIDOR_URL y SERVIDOR_CLAVE).
import { readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import type { EstadoRegistrado } from './generar-catalogo-beta';

const estadosPath = resolve(__dirname, '..', 'catalogo', 'estado-fichas.json');

export interface Validacion { fila: number; fecha: string; nombre: string; correo: string; ficha: string; decision: string; motivo: string }

const una = (texto: string) => texto.replace(/[\r\n|`<>]+/g, ' ').trim();

/** Aplica en orden de fecha; si una ficha tiene varias decisiones gana la última. */
export function aplicarValidaciones(estados: Record<string, EstadoRegistrado>, validaciones: Validacion[]) {
  const nuevos: Record<string, EstadoRegistrado> = structuredClone(estados);
  const aplicadas: Validacion[] = [];
  const ignoradas: { validacion: Validacion; motivo: string }[] = [];
  for (const v of [...validaciones].sort((a, b) => a.fecha.localeCompare(b.fecha))) {
    if (!nuevos[v.ficha]) { ignoradas.push({ validacion: v, motivo: 'la ficha no existe' }); continue; }
    const fecha = v.fecha.slice(0, 10);
    if (v.decision === 'VALIDAR') nuevos[v.ficha] = { estado: 'VALIDADA', validadoPor: una(v.nombre), fecha };
    else if (v.decision === 'RECHAZAR') nuevos[v.ficha] = { estado: 'RECHAZADA', validadoPor: una(v.nombre), fecha, motivo: una(v.motivo) };
    else { ignoradas.push({ validacion: v, motivo: 'decisión desconocida' }); continue; }
    aplicadas.push(v);
  }
  return { estados: nuevos, aplicadas, ignoradas };
}

export function cuerpoPr(aplicadas: Validacion[], ignoradas: { validacion: Validacion; motivo: string }[]) {
  const fila = (v: Validacion) => `| \`${una(v.ficha)}\` | ${v.decision === 'VALIDAR' ? 'Validada' : 'Rechazada'} | ${una(v.nombre)} (${una(v.correo)}) | ${v.fecha.slice(0, 10)} | ${una(v.motivo) || '—'} |`;
  return [
    'Before: estas fichas salían en la beta como "en revisión".',
    '',
    'After: salen con la decisión de los validadores. Al integrar este PR, la siguiente publicación de la beta las muestra así.',
    '',
    'Validaciones registradas en la beta (servidor propio, tabla validacion_beta):',
    '',
    '| Ficha | Decisión | Quién | Fecha | Motivo |',
    '|---|---|---|---|---|',
    ...aplicadas.map(fila),
    ...(ignoradas.length ? ['', 'Ignoradas:', '', ...ignoradas.map(i => `- \`${una(i.validacion.ficha)}\`: ${i.motivo}`)] : []),
    '',
    'Si no estás de acuerdo con alguna, cierra el PR o quita esa ficha del cambio antes de integrarlo.',
  ].join('\n');
}

async function servidor<T>(ruta: string, datos?: Record<string, unknown>): Promise<T> {
  const { SERVIDOR_URL, SERVIDOR_CLAVE } = process.env;
  if (!SERVIDOR_URL || !SERVIDOR_CLAVE) throw new Error('Faltan SERVIDOR_URL y SERVIDOR_CLAVE');
  const r = await fetch(`${SERVIDOR_URL.replace(/\/+$/, '')}/api/beta/${ruta}`, {
    method: datos ? 'POST' : 'GET',
    headers: { authorization: `Bearer ${SERVIDOR_CLAVE}`, ...(datos ? { 'content-type': 'application/json' } : {}) },
    body: datos ? JSON.stringify(datos) : undefined,
  });
  const respuesta = await r.json().catch(() => ({ ok: false, error: `HTTP ${r.status} sin JSON` })) as { ok?: boolean; error?: string } & T;
  if (!r.ok || !respuesta.ok) throw new Error(`servidor: ${respuesta.error ?? r.status}`);
  return respuesta;
}

function argumento(nombre: string) {
  const i = process.argv.indexOf(nombre);
  return i >= 0 ? process.argv[i + 1] : undefined;
}

async function main() {
  const marcar = argumento('--marcar');
  if (marcar) {
    const filas = JSON.parse(readFileSync(argumento('--filas')!, 'utf8')) as number[];
    await servidor('validaciones/marcar', { filas, pr: marcar });
    console.log(`Marcadas ${filas.length} filas con ${marcar}`);
    return;
  }
  const salida = argumento('--salida');
  if (!salida) throw new Error('Falta --salida <carpeta>');
  const { validaciones } = await servidor<{ validaciones: Validacion[] }>('validaciones/pendientes');
  const estados = JSON.parse(readFileSync(estadosPath, 'utf8')) as Record<string, EstadoRegistrado>;
  const { estados: nuevos, aplicadas, ignoradas } = aplicarValidaciones(estados, validaciones);
  writeFileSync(estadosPath, `${JSON.stringify(nuevos, null, 2)}\n`);
  writeFileSync(resolve(salida, 'cuerpo-pr.md'), cuerpoPr(aplicadas, ignoradas));
  writeFileSync(resolve(salida, 'filas.json'), JSON.stringify([...aplicadas, ...ignoradas.map(i => i.validacion)].map(v => v.fila)));
  console.log(`Validaciones: ${aplicadas.length} aplicadas, ${ignoradas.length} ignoradas.`);
}

if (process.argv[1]?.replaceAll('\\', '/').endsWith('/aplicar-validaciones.ts')) {
  main().catch(error => { console.error(error); process.exitCode = 1; });
}
