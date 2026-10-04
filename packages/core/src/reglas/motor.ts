import type { FichaModelo } from '../ficha';
import type { Conector, ContextoPuerto, Hallazgo, Resultado } from './tipos';

const ok = (): Resultado => ({ nivel: 'OK', hallazgos: [] });
const hallazgo = (nivel: Hallazgo['nivel'], codigo: string, mensaje: string, sugerencia = ''): Hallazgo =>
  ({ nivel, codigo, mensaje, sugerencia });
const resultado = (hallazgos: Hallazgo[]): Resultado => ({
  nivel: hallazgos.some(item => item.nivel === 'BLOQUEO') ? 'BLOQUEO' : hallazgos.length ? 'AVISO' : 'OK',
  hallazgos,
});

export function labelConector(conector: Conector): string {
  if (conector.familia === 'MC4') return `MC4 ${conector.genero}`;
  if (conector.familia === 'TERMINAL') return `Terminal ${conector.tipo || 'borne'}`;
  if (conector.familia === 'AC') return 'Toma 110 Vca';
  return conector.familia;
}

export function reglaMismoEquipo(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const mismo = a.equipoId && b.equipoId ? a.equipoId === b.equipoId : a.modelo.id === b.modelo.id;
  return mismo ? hallazgo('BLOQUEO', 'MISMO_EQUIPO', 'No conectes un puerto de un equipo a otro puerto del mismo equipo.') : null;
}

export function reglaQuimicaBanco(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  if (a.modelo.rol !== 'bateria' || b.modelo.rol !== 'bateria' ||
      a.puerto.polaridad !== b.puerto.polaridad || !a.modelo.quimica || !b.modelo.quimica ||
      a.modelo.quimica === b.modelo.quimica) return null;
  return hallazgo('BLOQUEO', 'QUIMICA_BANCO',
    `Químicas incompatibles en el banco: entrelazas ${a.modelo.quimica} (${a.modelo.modelo}) con ${b.modelo.quimica} (${b.modelo.modelo}). Mezclar plomo y litio en paralelo provoca corrientes de igualación, sobretensión y daño de las celdas.`,
    'Conecta baterías solo a pares de la MISMA química y voltaje, y usa un cargador/MPPT que declare ese perfil.');
}

export function reglaConector(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const c1 = a.puerto.conector, c2 = b.puerto.conector;
  if (c1.familia !== c2.familia) {
    const tramoSolar = a.modelo.rol === 'panel-fv' || a.modelo.rol === 'controlador-mppt';
    return hallazgo('BLOQUEO', 'CONECTOR',
      `Conectores incompatibles: ${a.puerto.nombre} (${labelConector(c1)}) contra ${b.puerto.nombre} (${labelConector(c2)}). No entran físicamente.`,
      `Conecta extremos del mismo tipo de conector. Aquí, el puerto ${a.puerto.nombre} solo admite ${labelConector(c1)}. Sugerencia para este tramo: ${tramoSolar ? 'conecta el panel a la entrada PV del MPPT con pares MC4.' : 'conecta solo extremos del mismo tipo de conector.'}`);
  }
  if (c1.familia === 'MC4' && c1.genero === c2.genero) {
    return hallazgo('BLOQUEO', 'MC4_GENERO', `Dos MC4 ${c1.genero}: no conectan entre sí.`,
      'Necesitas MC4 macho ↔ MC4 hembra. Invierte uno de los extremos (cable cruzado).');
  }
  if (c1.familia === 'TERMINAL') {
    const tipoA = c1.tipo || 'borne', tipoB = c2.tipo || 'borne';
    if (tipoA !== tipoB && tipoA !== 'borne' && tipoB !== 'borne') {
      return hallazgo('BLOQUEO', 'TERMINAL',
        `Terminales incompatibles: ${tipoA} vs ${tipoB}. No comparten tornería de conexión.`,
        `Usa el mismo tipo de terminal en ambos extremos, o un borne multipropósito que acepte ${tipoA} y ${tipoB}.`);
    }
  }
  return null;
}

export function reglaPolaridad(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  if (!a.puerto.polaridad && !b.puerto.polaridad) return null;
  if (!a.puerto.polaridad || !b.puerto.polaridad) {
    const sinPolaridad = !a.puerto.polaridad ? a.puerto : b.puerto;
    return hallazgo('BLOQUEO', 'POLARIDAD_INDEFINIDA',
      `${sinPolaridad.nombre} no tiene polaridad; no se conecta a un borne +/−.`,
      'Conecta solo puertos con polaridad compatible.');
  }
  if (a.puerto.polaridad && a.puerto.polaridad === b.puerto.polaridad) return null;
  return hallazgo('BLOQUEO', 'POLARIDAD',
    `Polaridad invertida: conectas ${a.puerto.nombre} (${a.puerto.polaridad}) con ${b.puerto.nombre} (${b.puerto.polaridad}). Al energizarse puede quemar la etapa de entrada.`,
    `Invierte la pareja: conecta ${a.puerto.nombre} con un puerto ${a.puerto.polaridad} y ${b.puerto.nombre} con un puerto ${b.puerto.polaridad} del otro equipo.`);
}

export function reglaVoltaje(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const v1 = a.puerto.v, v2 = b.puerto.v;
  if (typeof v1 !== 'number' || typeof v2 !== 'number' || !v1 || !v2 || v1 > 60 || v2 > 60 || Math.abs(v1 - v2) <= 2) return null;
  return hallazgo('BLOQUEO', 'VOLTAJE',
    `Voltajes incompatibles: ${a.puerto.nombre} (${v1} V) con ${b.puerto.nombre} (${v2} V). Un equipo de ${v2} V no acepta entrada de ${v1} V.`,
    `Busca el puerto correcto en ${a.modelo.modelo}: debe declarar ~${v2} V como el lado ${b.puerto.conector.familia}.`);
}

export function reglaQuimicaCarga(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const cargador = [a, b].find(ctx => (ctx.modelo.rol === 'cargador' || ctx.modelo.rol === 'controlador-mppt') && ctx.puerto.quimicas);
  const bateria = [a, b].find(ctx => ctx.modelo.rol === 'bateria' && ctx.modelo.quimica);
  if (!cargador || !bateria || cargador.puerto.quimicas?.includes(bateria.modelo.quimica!)) return null;
  return hallazgo('BLOQUEO', 'QUIMICA_CARGA',
    `Perfil de carga incompatible: ${cargador.modelo.modelo} declara [${cargador.puerto.quimicas!.join(', ')}] pero la batería es ${bateria.modelo.quimica}.`,
    `Usa un cargador/MPPT que soporte ${bateria.modelo.quimica}, o cambia el perfil de química del equipo.`);
}

export function reglaCableInversor(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const inversor = [a, b].find(ctx => ctx.modelo.rol === 'inversor' && ctx.puerto.nombre.startsWith('DC'));
  if (!inversor) return null;
  const voltaje = inversor.puerto.v;
  const corriente = typeof voltaje === 'number' && voltaje > 0 && inversor.modelo.potenciaW
    ? inversor.modelo.potenciaW / voltaje : undefined;
  return hallazgo('AVISO', 'CABLE_INVERSOR',
    `Entrada de inversor ${inversor.modelo.potenciaW ?? '?'} W @ ${voltaje ?? '?'} V → ~${corriente === undefined ? '?' : Number(corriente.toFixed(1))} A pico.`,
    'Cable mínimo 10 mm² (8 AWG) y fusible de 50 A en el positivo; lazo lo más corto posible.');
}

export function reglaBancoMppt(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  if (![a, b].some(ctx => ctx.modelo.rol === 'bateria') || ![a, b].some(ctx => ctx.modelo.rol === 'controlador-mppt')) return null;
  return hallazgo('AVISO', 'BANCO_MPPT', 'El MPPT controlará la carga a 12 V.',
    `Verifica que la corriente de carga (≤ ${a.puerto.imax && b.puerto.imax ? Math.max(a.puerto.imax, b.puerto.imax) : 40} A) no exceda ~0.15–0.25C del banco.`);
}

export function validarConexion(a: ContextoPuerto, b: ContextoPuerto): Resultado {
  for (const regla of [reglaMismoEquipo, reglaQuimicaBanco]) {
    const encontrado = regla(a, b);
    if (encontrado) return resultado([encontrado]);
  }
  // En una misma familia física, un puerto sin polaridad no es un borne de CC.
  if (a.puerto.conector.familia === b.puerto.conector.familia &&
      Boolean(a.puerto.polaridad) !== Boolean(b.puerto.polaridad)) {
    const indefinida = reglaPolaridad(a, b);
    if (indefinida) return resultado([indefinida]);
  }
  for (const regla of [reglaConector, reglaPolaridad, reglaVoltaje, reglaQuimicaCarga]) {
    const encontrado = regla(a, b);
    if (encontrado) return resultado([encontrado]);
  }
  const avisos = [reglaCableInversor(a, b), reglaBancoMppt(a, b)].filter((item): item is Hallazgo => item !== null);
  return avisos.length ? resultado(avisos) : ok();
}

export function validarDiagrama(
  catalogo: FichaModelo[],
  dispositivos: { id: string; modeloId: string }[],
  conexiones: { id: string; desde: string; puertoDesde: string; hacia: string; puertoHacia: string }[],
): Map<string, Resultado> {
  const modelos = new Map(catalogo.map(modelo => [modelo.id, modelo]));
  const equipos = new Map(dispositivos.map(dispositivo => [dispositivo.id, dispositivo]));
  const resultados = new Map<string, Resultado>();
  for (const conexion of conexiones) {
    const d1 = equipos.get(conexion.desde), d2 = equipos.get(conexion.hacia);
    if (!d1 || !d2) {
      resultados.set(conexion.id, resultado([hallazgo('BLOQUEO', 'SIN_EQUIPO', 'Falta uno de los equipos.')]));
      continue;
    }
    const m1 = modelos.get(d1.modeloId), m2 = modelos.get(d2.modeloId);
    if (!m1 || !m2) {
      resultados.set(conexion.id, resultado([hallazgo('BLOQUEO', 'SIN_MODELO', 'Modelo no catalogado.')]));
      continue;
    }
    const p1 = m1.puertos.find(puerto => puerto.id === conexion.puertoDesde);
    const p2 = m2.puertos.find(puerto => puerto.id === conexion.puertoHacia);
    if (!p1 || !p2) {
      resultados.set(conexion.id, resultado([hallazgo('BLOQUEO', 'SIN_PUERTO', 'Puerto declarado no existe en el equipo.')]));
      continue;
    }
    resultados.set(conexion.id, validarConexion({ modelo: m1, puerto: p1, equipoId: d1.id }, { modelo: m2, puerto: p2, equipoId: d2.id }));
  }
  return resultados;
}
