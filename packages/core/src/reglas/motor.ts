import type { FichaModelo } from '../ficha';
import type { Conector, ContextoPuerto, Hallazgo, Resultado } from './tipos';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama, type EntradasDiagrama } from './magnitudes';
import { puertosSobreocupados } from './ocupacion';
import { cablesEnCorto } from './cortocircuito';
import { calcularPresupuestos } from './presupuesto';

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
  if (conector.familia === 'FUSION') return 'empalme por fusión';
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

export function reglaSerie(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const rol = a.modelo.rol;
  if ((rol !== 'bateria' && rol !== 'panel-fv') || b.modelo.rol !== rol ||
      !a.puerto.polaridad || !b.puerto.polaridad || a.puerto.polaridad === b.puerto.polaridad) return null;
  const distintos = a.equipoId && b.equipoId ? a.equipoId !== b.equipoId : a.modelo.id !== b.modelo.id;
  if (!distintos) return null;
  if (a.modelo.id !== b.modelo.id) return hallazgo(rol === 'bateria' ? 'BLOQUEO' : 'AVISO', 'SERIE_MEZCLA',
    rol === 'bateria' ? 'No pongas en serie baterías de distinto modelo o química: se desbalancean y se dañan.'
      : 'Paneles de distinto modelo en serie pueden limitar la producción del arreglo.',
    'Usa equipos del mismo modelo para formar una serie.');
  const v = a.puerto.v;
  const voltaje = typeof v === 'number' ? `${v} V = ${Number((2 * v).toFixed(1))} V` : 'el voltaje del banco';
  return hallazgo('AVISO', 'SERIE',
    `Conexión en serie: se suman los voltajes (2 × ${voltaje}). Verifica que el controlador o inversor acepte ese voltaje.`,
    'Comprueba el voltaje total de la serie antes de conectar el controlador o inversor.');
}

export function reglaMezclaBanco(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  if (a.modelo.rol !== 'bateria' || b.modelo.rol !== 'bateria' ||
      !a.puerto.polaridad || a.puerto.polaridad !== b.puerto.polaridad ||
      a.modelo.id === b.modelo.id || !a.modelo.quimica || a.modelo.quimica !== b.modelo.quimica) return null;
  return hallazgo('AVISO', 'MEZCLA_BANCO',
    'No mezcles baterías de distinto modelo o capacidad en el mismo banco.',
    'Usa baterías del mismo modelo, química y capacidad en paralelo.');
}

export function reglaFvABateria(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  if (!((a.puerto.tipo === 'FV' && b.puerto.tipo === 'bateria') ||
      (b.puerto.tipo === 'FV' && a.puerto.tipo === 'bateria'))) return null;
  return hallazgo('BLOQUEO', 'FV_A_BATERIA',
    'Nunca conectes el panel directo a la batería: pasa por el controlador.',
    'Conecta el panel a la entrada FV del controlador y la batería a sus bornes BAT.');
}

export function reglaSalidaConSalida(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  if (a.puerto.sentido !== 'salida' || b.puerto.sentido !== 'salida' || reglaSerie(a, b)) return null;
  return hallazgo('BLOQUEO', 'SALIDA_CON_SALIDA',
    a.puerto.tipo === 'ac' && b.puerto.tipo === 'ac'
      ? 'Nunca unas la salida de dos inversores (ni con la red): se destruyen.'
      : 'No unas dos salidas eléctricas entre sí: puedes dañar los equipos.',
    'Conecta cada salida a una entrada compatible.');
}

export function reglaFuenteAInversor(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const inversor = [a, b].find(ctx => ctx.modelo.rol === 'inversor' && ctx.puerto.tipo === 'bateria');
  const fuente = [a, b].find(ctx => ctx.modelo.rol === 'controlador-mppt' || ctx.modelo.rol === 'cargador');
  if (!inversor || !fuente) return null;
  return hallazgo('BLOQUEO', 'FUENTE_A_INVERSOR',
    'Conecta el inversor directo a la batería con fusible, no al controlador ni al cargador.',
    'Lleva la entrada CD del inversor a los bornes de la batería con fusible adecuado.');
}

export function reglaConector(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const c1 = a.puerto.conector, c2 = b.puerto.conector;
  if (c1.familia !== c2.familia) {
    // Una fibra para fusión no lleva conector: se empalma con un pigtail del conector del otro lado.
    const fusion = [c1, c2].find(c => c.familia === 'FUSION');
    const otro = fusion === c1 ? c2 : c1;
    if (fusion && ['SC', 'LC'].includes(otro.familia)) {
      return hallazgo('AVISO', 'EMPALME_PIGTAIL',
        `Este extremo va empalmado por fusión: lleva un pigtail ${otro.familia} para llegar al otro puerto.`,
        `Funde un pigtail ${otro.familia} con el pulido del puerto de destino y protege el empalme en la charola.`);
    }
    if (a.puerto.tipo === 'FV' && b.puerto.tipo === 'FV' &&
        [c1.familia, c2.familia].includes('MC4') && [c1.familia, c2.familia].includes('TERMINAL')) {
      return hallazgo('AVISO', 'CONECTOR_ADAPTADOR',
        'Usa cable solar con MC4 del lado del panel y punta al borne del controlador.',
        'Verifica polaridad y calibre del cable adaptador.');
    }
    if (['carga-cd', 'bateria'].includes(a.puerto.tipo) && ['carga-cd', 'bateria'].includes(b.puerto.tipo) &&
        [c1.familia, c2.familia].includes('DC-JACK') && [c1.familia, c2.familia].includes('TERMINAL')) {
      // Un técnico no mete dos cables sueltos en un jack: el equipo se alimenta con el plug de su eliminador.
      return hallazgo('BLOQUEO', 'JACK_SOLO_PLUG',
        'A una entrada CD de jack no se le conectan dos cables sueltos: solo entra el plug de un eliminador.',
        'Usa el eliminador original del equipo: enchúfalo a una toma de corriente alterna y mete su plug en la entrada CD. ' +
        'En un sitio solar, la corriente alterna sale de un inversor conectado a la batería.');
    }
    const tramoSolar = a.modelo.rol === 'panel-fv' || a.modelo.rol === 'controlador-mppt';
    return hallazgo('BLOQUEO', 'CONECTOR',
      `Conectores incompatibles: ${a.puerto.nombre} (${labelConector(c1)}) contra ${b.puerto.nombre} (${labelConector(c2)}). No entran físicamente.`,
      `Conecta extremos del mismo tipo de conector. Aquí, el puerto ${a.puerto.nombre} solo admite ${labelConector(c1)}. Sugerencia para este tramo: ${tramoSolar ? 'conecta el panel a la entrada PV del MPPT con pares MC4.' : 'conecta solo extremos del mismo tipo de conector.'}`);
  }
  if (c1.familia === 'MC4' && c1.genero === c2.genero) {
    return hallazgo('BLOQUEO', 'MC4_GENERO', `Dos MC4 ${c1.genero}: no conectan entre sí.`,
      'Necesitas MC4 macho ↔ MC4 hembra. Invierte uno de los extremos (cable cruzado).');
  }
  // Entre bornes de batería cada cable lleva su zapata: T4 con M8 se conecta igual.
  const entreBaterias = a.modelo.rol === 'bateria' && b.modelo.rol === 'bateria';
  if (c1.familia === 'TERMINAL' && !entreBaterias) {
    const tipoA = c1.tipo || 'borne', tipoB = c2.tipo || 'borne';
    if (tipoA !== tipoB && tipoA !== 'borne' && tipoB !== 'borne') {
      return hallazgo('BLOQUEO', 'TERMINAL',
        `Terminales incompatibles: ${tipoA} vs ${tipoB}. No comparten tornería de conexión.`,
        `Usa el mismo tipo de terminal en ambos extremos, o un borne multipropósito que acepte ${tipoA} y ${tipoB}.`);
    }
  }
  return null;
}

export function reglaPoeDirecto(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const salidas = [a, b].filter(ctx => ctx.puerto.tipo === 'poe-out');
  if (salidas.length === 2) return hallazgo('BLOQUEO', 'POE_DOS_FUENTES',
    'No conectes dos fuentes PoE entre sí: pueden dañarse.', 'Conecta una salida PoE a una entrada PoE compatible.');
  const fuente = salidas[0];
  const destino = fuente === a ? b : a;
  if (fuente && destino.puerto.tipo === 'datos' &&
      typeof fuente.puerto.poe === 'string' &&
      ['pasivo', 'pasivo-24', 'pasivo-48'].includes(fuente.puerto.poe)) {
    return hallazgo('BLOQUEO', 'POE_A_PUERTO_SIN_POE',
      'El PoE pasivo puede dañar un puerto que no lo espera.',
      'Usa un puerto de entrada PoE que admita el modo y voltaje de la fuente.');
  }
  return null;
}

export function reglaPolaridad(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  if (reglaSerie(a, b)) return null;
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
  const fuente = a.puerto.sentido === 'salida' ? a : b.puerto.sentido === 'salida' ? b : undefined;
  const destino = fuente === a ? b : a;
  const elegido = fuente?.puerto.ajusteV && fuente.modelo.ajustes?.find(item => item.id === fuente.puerto.ajusteV);
  const valor = elegido ? Number(fuente?.ajustes?.[elegido.id] ?? elegido.defecto) : fuente?.puerto.v;
  if (fuente && typeof valor === 'number' && Number.isFinite(valor) && valor > 0) {
    const limite = destino.puerto.v;
    const minimo = typeof limite === 'number' ? limite : Array.isArray(limite) ? Math.min(...limite) : undefined;
    const maximo = destino.puerto.vmax ?? (typeof limite === 'number' ? limite : Array.isArray(limite) ? Math.max(...limite) : undefined);
    if (minimo === undefined && maximo === undefined) return null;
    if (destino.modelo.rol !== 'bateria' && minimo !== undefined && valor < minimo) return hallazgo('AVISO', 'SUBVOLTAJE',
      `El equipo necesita al menos ${minimo} V y recibe ${valor} V; permanece apagado.`,
      'Usa un eliminador o convertidor que entregue el voltaje mínimo de la ficha.');
    if (destino.modelo.rol === 'bateria' || maximo === undefined || valor <= maximo) return null;
    return hallazgo('BLOQUEO', 'VOLTAJE',
      `Voltaje incompatible: ${fuente.puerto.nombre} entrega ${valor} V y ${destino.puerto.nombre} admite ${minimo ?? '?'}–${maximo ?? '?'} V.`,
      'Selecciona una fuente y un ajuste de voltaje compatibles con el equipo.');
  }
  const v1 = a.puerto.v, v2 = b.puerto.v;
  if (typeof v1 !== 'number' || typeof v2 !== 'number' || !v1 || !v2 || v1 > 60 || v2 > 60 || Math.abs(v1 - v2) <= 2) return null;
  return hallazgo('BLOQUEO', 'VOLTAJE',
    `Voltajes incompatibles: ${a.puerto.nombre} (${v1} V) con ${b.puerto.nombre} (${v2} V). Un equipo de ${v2} V no acepta entrada de ${v1} V.`,
    `Busca el puerto correcto en ${a.modelo.modelo}: debe declarar ~${v2} V como el lado ${b.puerto.conector.familia}.`);
}

export function reglaTipoEnergia(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const ac = [a, b].filter(ctx => ctx.puerto.tipo === 'ac');
  const cd = [a, b].filter(ctx => ['bateria', 'carga-cd', 'FV'].includes(ctx.puerto.tipo));
  if (!ac.length || !cd.length) return null;
  return hallazgo('BLOQUEO', 'CA_CD_DIRECTO',
    'La corriente alterna no se conecta directamente a una entrada de corriente directa.',
    'Usa un eliminador CA→CD o el cargador y la batería adecuados.');
}

export function reglaFuentesDirectas(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const roles = [a.modelo.rol, b.modelo.rol];
  if (roles.includes('linea-ca') && roles.includes('linea-cd')) return hallazgo('BLOQUEO', 'FUENTES_DIRECTAS',
    'No unas directamente la red CFE con la línea de batería o solar.',
    'La red CFE llega al cargador; el cargador alimenta la batería, y la batería alimenta la línea CD.');
  if (roles.includes('linea-ca') && roles.includes('inversor') && a.puerto.tipo === 'ac' && b.puerto.tipo === 'ac')
    return hallazgo('BLOQUEO', 'INVERSOR_RED',
      'La salida de este inversor aislado no se conecta a la red CFE.',
      'Conecta las cargas CA al inversor o a la red mediante un equipo de transferencia adecuado.');
  return null;
}

export function reglaCorrienteFuente(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const fuente = a.puerto.sentido === 'salida' ? a : b.puerto.sentido === 'salida' ? b : undefined;
  const destino = fuente === a ? b : a;
  if (!fuente || destino.puerto.sentido === 'salida' || fuente.puerto.polaridad === '-' || !destino.modelo.potenciaW) return null;
  const ajuste = fuente.puerto.ajusteImax && fuente.modelo.ajustes?.find(item => item.id === fuente.puerto.ajusteImax);
  const limite = ajuste ? Number(fuente.ajustes?.[ajuste.id] ?? ajuste.defecto) : fuente.puerto.imax;
  const ajusteV = fuente.puerto.ajusteV && fuente.modelo.ajustes?.find(item => item.id === fuente.puerto.ajusteV);
  const voltaje = ajusteV ? Number(fuente.ajustes?.[ajusteV.id] ?? ajusteV.defecto) : fuente.puerto.v;
  if (typeof limite !== 'number' || typeof voltaje !== 'number' || !Number.isFinite(limite) ||
    !Number.isFinite(voltaje) || limite <= 0 || voltaje <= 0 || limite * voltaje + 0.001 >= destino.modelo.potenciaW) return null;
  return hallazgo('BLOQUEO', 'CORRIENTE_FUENTE',
    `La fuente entrega hasta ${limite} A a ${voltaje} V (${limite * voltaje} W), pero ${destino.modelo.modelo} requiere hasta ${destino.modelo.potenciaW} W.`,
    'Usa una fuente con suficiente corriente para la carga máxima.');
}

export function reglaQuimicaCarga(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const cargador = [a, b].find(ctx => (ctx.modelo.rol === 'cargador' || ctx.modelo.rol === 'controlador-mppt') && ctx.puerto.quimicas);
  const bateria = [a, b].find(ctx => ctx.modelo.rol === 'bateria' && ctx.modelo.quimica);
  if (!cargador || !bateria || cargador.puerto.quimicas?.includes(bateria.modelo.quimica!)) return null;
  return hallazgo('BLOQUEO', 'QUIMICA_CARGA',
    `Perfil de carga incompatible: ${cargador.modelo.modelo} declara [${cargador.puerto.quimicas!.join(', ')}] pero la batería es ${bateria.modelo.quimica}.`,
    `Usa un cargador/MPPT que soporte ${bateria.modelo.quimica}, o cambia el perfil de química del equipo.`);
}

export function reglaPerfilBateria(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const fuente = [a, b].find(ctx => (ctx.modelo.rol === 'controlador-mppt' || ctx.modelo.rol === 'cargador') &&
    ctx.modelo.ajustes?.some(ajuste => ajuste.puertos?.includes(ctx.puerto.id)));
  const bateria = [a, b].find(ctx => ctx.modelo.rol === 'bateria' && ctx.modelo.quimica);
  if (!fuente || !bateria) return null;
  const ajuste = fuente.modelo.ajustes?.find(item => item.puertos?.includes(fuente.puerto.id));
  if (!ajuste) return null;
  const valor = fuente.ajustes?.[ajuste.id] ?? ajuste.defecto;
  const opcion = ajuste.opciones.find(item => item.valor === valor);
  if (!opcion) return hallazgo('BLOQUEO', 'PERFIL_BATERIA',
    `El ajuste ${ajuste.nombre} (${valor}) no existe para ${fuente.modelo.modelo}.`,
    `Elige una opción válida para ${ajuste.nombre}.`);
  const quimica = bateria.modelo.quimica!;
  if (opcion.quimicas?.includes(quimica)) return null;
  const recomendada = ajuste.opciones.find(item => item.quimicas?.includes(quimica));
  if (quimica === 'LiFePO4') return hallazgo('BLOQUEO', 'PERFIL_BATERIA',
    fuente.modelo.rol === 'controlador-mppt'
      ? `El controlador está en perfil ${opcion.etiqueta}: ecualiza a más de 14.6 V, el BMS de la batería de litio corta y el controlador se apaga. Cambia el tipo de batería a LiFePO4.`
      : `El cargador está en ${opcion.etiqueta}: la curva para plomo-ácido puede dañar la batería LiFePO4. Selecciona ${recomendada?.etiqueta ?? 'la curva para litio'}.`,
    `Configura ${ajuste.nombre} en ${recomendada?.etiqueta ?? 'una opción LiFePO4'}.`);
  if (opcion.quimicas?.includes('LiFePO4')) return hallazgo('AVISO', 'PERFIL_BATERIA',
    `Perfil de litio con batería de plomo-ácido: la carga queda incompleta y se acorta su vida. Usa el perfil ${recomendada?.etiqueta ?? quimica}. Ajuste actual: ${opcion.etiqueta}.`,
    `Selecciona ${recomendada?.etiqueta ?? `un perfil ${quimica}`}.`);
  return hallazgo('AVISO', 'PERFIL_BATERIA',
    `El perfil ${opcion.etiqueta} no coincide con la batería (${quimica}); ajústalo.`,
    `Selecciona ${recomendada?.etiqueta ?? `un perfil ${quimica}`}.`);
}

export function reglaCorrienteCarga(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const cargador = [a, b].find(ctx => (ctx.modelo.rol === 'cargador' || ctx.modelo.rol === 'controlador-mppt') &&
    ctx.puerto.quimicas?.length && typeof ctx.puerto.imax === 'number');
  const bateria = [a, b].find(ctx => ctx.modelo.rol === 'bateria' && typeof ctx.puerto.imax === 'number' && ctx.puerto.imax > 0);
  if (!cargador || !bateria || !cargador.puerto.imax || !bateria.puerto.imax || cargador.puerto.imax <= bateria.puerto.imax) return null;
  const cantidad = Math.ceil(cargador.puerto.imax / bateria.puerto.imax);
  return hallazgo('AVISO', 'CORRIENTE_CARGA',
    `El controlador carga hasta ${cargador.puerto.imax} A y esta batería acepta ${bateria.puerto.imax} A: pon al menos ${cantidad} en paralelo.`,
    'Reduce la corriente de carga o usa un banco que admita esa corriente.');
}

export function reglaCableInversor(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const inversor = [a, b].find(ctx => ctx.modelo.rol === 'inversor' && ctx.puerto.tipo === 'bateria');
  if (!inversor) return null;
  const v = inversor.puerto.v;
  // Con un rango se calcula con el voltaje más bajo: es cuando el inversor pide más corriente.
  const voltaje = typeof v === 'number' ? v : Array.isArray(v) ? Math.min(...v) : undefined;
  const corriente = voltaje !== undefined && voltaje > 0 && inversor.modelo.potenciaW
    ? inversor.modelo.potenciaW / (voltaje * 0.9) : undefined;
  const fusible = corriente === undefined ? undefined : [30, 40, 50, 60, 80, 100].find(a => a >= 1.25 * corriente);
  return hallazgo('AVISO', 'CABLE_INVERSOR',
    `Entrada de inversor ${inversor.modelo.potenciaW ?? '?'} W @ ${voltaje ?? '?'} V → ~${corriente === undefined ? '?' : Number(corriente.toFixed(1))} A con eficiencia del 90 %.`,
    `Cable mínimo 10 mm² (8 AWG) y fusible de ${fusible === undefined ? 'capacidad calculada' : `${fusible} A`} en el positivo; lazo lo más corto posible.`);
}

export function reglaBateriaEnCarga(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const bateria = [a, b].find(ctx => ctx.modelo.rol === 'bateria');
  const salida = [a, b].find(ctx => ctx.modelo.rol === 'controlador-mppt' && ctx.puerto.tipo === 'carga-cd' && ctx.puerto.sentido === 'salida');
  if (!bateria || !salida) return null;
  return hallazgo('BLOQUEO', 'BATERIA_EN_CARGA',
    'La batería no va en la salida de carga (LOAD) del controlador: esa salida es para equipos de CD y el controlador no la carga por ahí.',
    'Conecta la batería a los bornes BAT del controlador y los equipos de CD a la salida LOAD.');
}

export function reglaBancoMppt(a: ContextoPuerto, b: ContextoPuerto): Hallazgo | null {
  const bateria = [a, b].find(ctx => ctx.modelo.rol === 'bateria');
  const controlador = [a, b].find(ctx => ctx.modelo.rol === 'controlador-mppt' && ctx.puerto.tipo === 'bateria');
  if (!bateria || !controlador) return null;
  const v = bateria.puerto.v;
  const voltaje = typeof v === 'number' ? v : Array.isArray(v) ? v.join('/') : '?';
  return hallazgo('AVISO', 'BANCO_MPPT', `El MPPT controlará la carga a ${voltaje} V.`,
    `Verifica que la corriente de carga (≤ ${controlador.puerto.imax ?? '?'} A) no exceda ~0.15–0.25C del banco.`);
}

export function validarConexion(a: ContextoPuerto, b: ContextoPuerto): Resultado {
  for (const regla of [reglaMismoEquipo, reglaQuimicaBanco, reglaFvABateria, reglaBateriaEnCarga, reglaFuenteAInversor, reglaPoeDirecto, reglaFuentesDirectas, reglaTipoEnergia]) {
    const encontrado = regla(a, b);
    if (encontrado) return resultado([encontrado]);
  }
  const serie = reglaSerie(a, b);
  if (serie?.nivel === 'BLOQUEO') return resultado([serie]);
  const encontrados: Hallazgo[] = serie ? [serie] : [];
  // En una misma familia física, un puerto sin polaridad no es un borne de CC.
  if (a.puerto.conector.familia === b.puerto.conector.familia &&
      Boolean(a.puerto.polaridad) !== Boolean(b.puerto.polaridad)) {
    const indefinida = reglaPolaridad(a, b);
    if (indefinida) return resultado([...encontrados, indefinida]);
  }
  for (const regla of [reglaConector, reglaPolaridad, reglaVoltaje, reglaCorrienteFuente, reglaQuimicaCarga, reglaPerfilBateria, reglaSalidaConSalida]) {
    const encontrado = regla(a, b);
    if (encontrado) {
      encontrados.push(encontrado);
      if (encontrado.nivel === 'BLOQUEO') return resultado(encontrados);
    }
  }
  encontrados.push(...[reglaMezclaBanco(a, b), reglaCorrienteCarga(a, b), reglaCableInversor(a, b), reglaBancoMppt(a, b)]
    .filter((item): item is Hallazgo => item !== null));
  return encontrados.length ? resultado(encontrados) : ok();
}

export function validarEnlaceRf(a: FichaModelo, b: FichaModelo): Resultado {
  if (!a.rf || !b.rf) return ok();
  const hallazgos: Hallazgo[] = [];
  if (a.rf.protocolo !== b.rf.protocolo) hallazgos.push(hallazgo('AVISO', 'RF_PROTOCOLO',
    `Los radios usan tecnologías distintas: ${a.rf.protocolo} y ${b.rf.protocolo}.`,
    'Usa radios con el mismo protocolo de enlace.'));
  if (a.rf.frecuenciaMHz[1] < b.rf.frecuenciaMHz[0] || b.rf.frecuenciaMHz[1] < a.rf.frecuenciaMHz[0]) {
    hallazgos.push(hallazgo('AVISO', 'RF_BANDA',
      'Los rangos de frecuencia de los radios no se traslapan.',
      'Elige radios que compartan una banda de operación.'));
  }
  if (a.rf.modo === b.rf.modo && (a.rf.modo === 'SM' || a.rf.modo === 'AP')) {
    hallazgos.push(hallazgo('AVISO', 'RF_MODO',
      `Ambos radios están configurados como ${a.rf.modo}; el enlace necesita un AP y un SM.`,
      'Configura un extremo como AP y el otro como SM.'));
  }
  return hallazgos.length ? resultado(hallazgos) : ok();
}

export function validarDiagrama(
  catalogo: FichaModelo[],
  dispositivos: DispositivoDiagrama[],
  conexiones: ConexionDiagrama[],
  entradas?: EntradasDiagrama,
): Map<string, Resultado> {
  const modelos = new Map(catalogo.map(modelo => [modelo.id, modelo]));
  const equipos = new Map(dispositivos.map(dispositivo => [dispositivo.id, dispositivo]));
  const resultados = new Map<string, Resultado>();
  const magnitudes = entradas ? calcularMagnitudes(catalogo, dispositivos, conexiones, entradas) : undefined;
  const sobreocupadas = puertosSobreocupados(catalogo, dispositivos, conexiones);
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
    const base = validarConexion({ modelo: m1, puerto: p1, equipoId: d1.id, ajustes: d1.ajustes },
      { modelo: m2, puerto: p2, equipoId: d2.id, ajustes: d2.ajustes });
    if (!magnitudes || base.nivel === 'BLOQUEO') { resultados.set(conexion.id, base); continue; }
    const destino = p1.tipo === 'poe-in' ? { equipoId: d1.id, puerto: p1 } :
      p2.tipo === 'poe-in' ? { equipoId: d2.id, puerto: p2 } : undefined;
    if (!destino) {
      const entrada = p1.sentido === 'entrada' && p1.polaridad === '+' ? { equipoId: d1.id, puerto: p1 }
        : p2.sentido === 'entrada' && p2.polaridad === '+' ? { equipoId: d2.id, puerto: p2 } : undefined;
      const fichaEntrada = entrada && modelos.get(equipos.get(entrada.equipoId)?.modeloId ?? '');
      const esConsumoFinal = fichaEntrada && ![
        'toma', 'linea-ca', 'linea-cd', 'bloque-distribucion', 'convertidor-cd', 'eliminador',
        'inyector-fuente', 'bateria', 'mppt',
      ].includes(fichaEntrada.rol);
      const minimo = esConsumoFinal && entrada && Array.isArray(entrada.puerto.v)
        ? Math.min(...entrada.puerto.v) : undefined;
      const valor = entrada && magnitudes.get(entrada.equipoId)?.voltajeEntrada;
      const margen = minimo !== undefined && valor !== undefined && valor >= minimo && valor <= minimo * 1.1
        ? hallazgo('AVISO', 'MARGEN_VOLTAJE',
          `Margen de voltaje bajo: el equipo recibe ${valor} V, muy cerca de su mínimo de ${minimo} V; una caída en el cable puede apagarlo.`,
          'Para este equipo considera 24 V o un elevador compatible, según su ficha técnica.') : undefined;
      resultados.set(conexion.id, margen ? resultado([...base.hallazgos, margen]) : base);
      continue;
    }
    const valor = magnitudes.get(destino.equipoId)?.poeEntradaV ?? 0;
    const origenId = destino.equipoId === d1.id ? d2.id : d1.id;
    const origen = modelos.get(equipos.get(origenId)?.modeloId ?? '');
    const alimentacionOrigen = magnitudes.get(origenId);
    const origenApagado = origen?.rol !== 'bateria' && !((alimentacionOrigen?.voltajeEntrada ?? 0) > 0 ||
      (alimentacionOrigen?.poeEntradaV ?? 0) > 0);
    const otraAlimentacion = magnitudes.get(destino.equipoId)?.voltajeEntrada;
    const minimo = typeof destino.puerto.v === 'number' ? destino.puerto.v :
      Array.isArray(destino.puerto.v) ? Math.min(...destino.puerto.v) : undefined;
    let hallazgoPoe: Hallazgo | undefined;
    if (destino.puerto.vmax !== undefined && valor > destino.puerto.vmax) {
      hallazgoPoe = hallazgo('BLOQUEO', 'POE_VOLTAJE',
        `Llegan ${valor} V a un equipo de máximo ${destino.puerto.vmax} V: se quema.`,
        'Reduce el voltaje PoE o usa un equipo compatible.');
    } else if ((otraAlimentacion === undefined || otraAlimentacion === 0) &&
               (valor === 0 || (minimo !== undefined && valor < minimo))) {
      hallazgoPoe = hallazgo('AVISO', 'POE_INSUFICIENTE',
        valor === 0
          ? origenApagado
            ? `El equipo de origen está apagado; no hay enlace de datos ni alimentación PoE (se necesitan al menos ${minimo ?? '?'} V).`
            : `Hay enlace de datos, pero el equipo no enciende: este cable no le lleva PoE (necesita al menos ${minimo ?? '?'} V).`
          : `El equipo no enciende: necesita al menos ${minimo ?? '?'} V y recibe ${valor} V.`,
        'Conéctalo a un puerto PoE out con el voltaje correcto o alimenta el cable con un inyector PoE.');
    }
    resultados.set(conexion.id, hallazgoPoe ? resultado([...base.hallazgos, hallazgoPoe]) : base);
  }
  // Un conector físico con más cables de los que admite bloquea las conexiones de más.
  for (const [id, ocupado] of sobreocupadas) {
    const actual = resultados.get(id);
    resultados.set(id, resultado([ocupado, ...(actual?.hallazgos.filter(h => h.codigo !== 'PUERTO_OCUPADO') ?? [])]));
  }
  // Paneles en serie: cada uno pasa solo, pero la suma del Voc puede rebasar la entrada FV del controlador.
  if (magnitudes) for (const conexion of conexiones) {
    for (const [equipoId, puertoId] of [[conexion.desde, conexion.puertoDesde], [conexion.hacia, conexion.puertoHacia]] as const) {
      const modelo = modelos.get(equipos.get(equipoId)?.modeloId ?? '');
      const puerto = modelo?.puertos.find(p => p.id === puertoId);
      const voc = magnitudes.get(equipoId)?.vocEntrada;
      if (puerto?.tipo !== 'FV' || puerto.sentido !== 'entrada' || puerto.vmax === undefined || voc === undefined || voc <= puerto.vmax) continue;
      const exceso = hallazgo('BLOQUEO', 'VOC_EXCEDIDO',
        `Los paneles en serie suman ${voc} V de Voc y la entrada FV de ${modelo!.modelo} admite máximo ${puerto.vmax} V: se daña el controlador.`,
        'Quita paneles de la serie o ponlos en paralelo, o usa un controlador de mayor voltaje FV.');
      const actual = resultados.get(conexion.id);
      resultados.set(conexion.id, resultado([exceso, ...(actual?.hallazgos.filter(h => h.codigo !== exceso.codigo) ?? [])]));
    }
  }
  // Cables que, juntos, cierran un lazo directo entre baterías: ninguno se ve mal por separado.
  for (const [id, corto] of cablesEnCorto(catalogo, dispositivos, conexiones)) {
    const actual = resultados.get(id);
    resultados.set(id, resultado([corto, ...(actual?.hallazgos.filter(h => h.codigo !== 'CORTOCIRCUITO') ?? [])]));
  }
  const presupuestos = calcularPresupuestos(catalogo, dispositivos, conexiones);
  for (const conexion of conexiones) {
    const par = [[conexion.desde, conexion.puertoDesde], [conexion.hacia, conexion.puertoHacia]] as const;
    for (const [equipoId, puertoId] of par) {
      const modelo = modelos.get(equipos.get(equipoId)?.modeloId ?? '');
      if (modelo?.puertos.find(p => p.id === puertoId)?.sentido !== 'salida') continue;
      const presupuesto = presupuestos.get(equipoId);
      // 9 V × 0.6 A da 5.3999… W: sin la tolerancia, un equipo justo en el límite de su fuente salía como excedido.
      if (!presupuesto?.disponibleW || presupuesto.usadaW <= presupuesto.disponibleW + 1e-6) continue;
      const aviso = hallazgo('AVISO', 'PRESUPUESTO_CORRIENTE',
        `Las cargas usan hasta ${presupuesto.usadaW.toFixed(1)} W y este distribuidor admite ${presupuesto.disponibleW.toFixed(1)} W en total.`,
        'Reduce las cargas o usa una distribución y protección de mayor capacidad.');
      const actual = resultados.get(conexion.id);
      if (actual && !actual.hallazgos.some(h => h.codigo === aviso.codigo))
        resultados.set(conexion.id, resultado([...actual.hallazgos, aviso]));
    }
  }
  return resultados;
}
