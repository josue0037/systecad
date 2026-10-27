import type { FichaModelo, Instalacion, Peligro } from '../ficha';
import type { Rol } from '../reglas/tipos';
import { calcularMagnitudes, type ConexionDiagrama, type DispositivoDiagrama } from '../reglas/magnitudes';
import { resolverEnergia } from '../reglas/energia';
import { validarConexion } from '../reglas/motor';
import { cablesMaximos } from '../reglas/ocupacion';

type Puerto = FichaModelo['puertos'][number];
export type FaseRecomendacion = 'preparar' | 'conectar' | 'energizar' | 'desconectar';
/** hecho: el cable ya está y es válido · revisar: está, pero algo no cuadra · pendiente: falta · info: solo se lee. */
export type EstadoPaso = 'hecho' | 'pendiente' | 'revisar' | 'info';

export interface EquipoRecomendacion extends DispositivoDiagrama { nombre?: string }
/** `creadoEn` (ms) dice en qué orden se dibujaron los cables; los lienzos viejos no lo tienen. */
export interface ConexionRecomendacion extends ConexionDiagrama { creadoEn?: number }
export interface BorneRecomendado { equipo: string; puerto: string }
export interface PasoRecomendado {
  id: string;
  fase: FaseRecomendacion;
  texto: string;
  porQue?: string;
  peligro?: Peligro;
  fuente?: string;
  estado: EstadoPaso;
  equipos: string[];
  /** Bornes del equipo del paso, para resaltarlos en el lienzo. */
  puertos?: BorneRecomendado[];
  /** Bornes libres del otro lado (un equipo del lienzo que sirve), cuando el cable aún falta. */
  destinos?: BorneRecomendado[];
  /** Se conectó antes que un paso anterior del mismo equipo: solo avisa. */
  fueraDeOrden?: boolean;
  /** Al quitar este equipo, estos se quedan sin energía (nombres y, para marcarlos en el lienzo, ids). */
  sinEnergia?: string[];
  sinEnergiaIds?: string[];
}
export interface Recomendaciones { pasos: PasoRecomendado[]; pendientes: number; vacio: boolean }
export interface OpcionesRecomendacion {
  /** Bornes marcados en campo (No funciona o Deshabilitado), como `equipo:puerto`: no se proponen como libres. */
  noDisponibles?: ReadonlySet<string>;
}

/** Orden en campo: primero lo que fija el voltaje del sistema (controlador), después lo que cuelga de la batería. */
const ORDEN_CONECTAR: Rol[] = ['controlador-mppt', 'inversor', 'cargador', 'inyector-fuente'];
const ORDEN_DESCONECTAR: Rol[] = ['inyector-fuente', 'inversor', 'cargador', 'controlador-mppt'];

/** Si la ficha no trae `instalacion`, se usa el orden común de su rol. */
const PLANTILLAS: Partial<Record<Rol, { tipos: Puerto['tipo'][]; fuente: string }>> = {
  'controlador-mppt': { tipos: ['bateria', 'carga-cd', 'FV'], fuente: 'Orden común de los controladores MPPT (este modelo aún no tiene manual en la app)' },
  inversor: { tipos: ['bateria', 'ac'], fuente: 'Orden común de los inversores (este modelo aún no tiene manual en la app)' },
  cargador: { tipos: ['bateria', 'ac'], fuente: 'Orden común de los cargadores (este modelo aún no tiene manual en la app)' },
  'inyector-fuente': { tipos: ['poe-out', 'datos', 'ac'], fuente: 'Orden común de los adaptadores PoE (guías rápidas de Ubiquiti)' },
};

const POR_QUE: Partial<Record<Puerto['tipo'], string>> = {
  bateria: 'Con la batería conectada primero, el equipo reconoce el voltaje del sistema (12 o 24 V) antes de recibir energía de otro lado.',
  FV: 'Si conectas los paneles sin batería, el controlador no sabe si el sistema es de 12 o 24 V y el voltaje de los paneles llega sin control.',
  'poe-out': 'El radio y su cable quedan listos antes de que el adaptador tenga corriente: así no se conecta un PoE energizado.',
  ac: 'La corriente alterna se conecta al final, cuando todo lo demás ya está cableado.',
};

interface Equipo extends EquipoRecomendacion { ficha: FichaModelo }

const etiqueta = (puertos: Puerto[]) => [...new Set(puertos.map(p => p.nombre.replace(/\s*[+−-]$/, '').trim()))].join(' / ');
const lista = (nombres: string[]) => nombres.length > 3 ? `${nombres.slice(0, 3).join(', ')} y ${nombres.length - 3} más`
  : nombres.length <= 1 ? nombres.join('') : `${nombres.slice(0, -1).join(', ')} y ${nombres[nombres.length - 1]}`;
const tieneEnergia = (e?: { origen?: unknown; voltajeCA?: number; voltajeEntrada?: number; poeEntradaV?: number }) =>
  Boolean(e && (e.origen || e.voltajeCA || e.voltajeEntrada || e.poeEntradaV));

/**
 * Pasos para armar en campo lo que hay en el lienzo: por dónde empezar, cómo
 * energizar y en qué orden desconectar, con la fuente del manual de cada paso.
 * No bloquea nada: solo dice el orden y marca lo que ya está hecho.
 */
export function recomendar(catalogo: FichaModelo[], dispositivos: EquipoRecomendacion[], conexiones: ConexionRecomendacion[],
  opciones: OpcionesRecomendacion = {}): Recomendaciones {
  const fichas = new Map(catalogo.map(f => [f.id, f]));
  const equipos: Equipo[] = dispositivos.flatMap(d => { const ficha = fichas.get(d.modeloId); return ficha ? [{ ...d, ficha }] : []; });
  const porId = new Map(equipos.map(e => [e.id, e]));
  const nombre = (e: Equipo) => e.nombre?.trim() || e.ficha.modelo;
  const vecinos = new Map<string, { equipo: Equipo; puerto: Puerto; conexion: ConexionRecomendacion }[]>();
  for (const c of conexiones) {
    const a = porId.get(c.desde), b = porId.get(c.hacia);
    const pa = a?.ficha.puertos.find(p => p.id === c.puertoDesde), pb = b?.ficha.puertos.find(p => p.id === c.puertoHacia);
    if (!a || !b || !pa || !pb) continue;
    vecinos.set(`${a.id}:${pa.id}`, [...(vecinos.get(`${a.id}:${pa.id}`) ?? []), { equipo: b, puerto: pb, conexion: c }]);
    vecinos.set(`${b.id}:${pb.id}`, [...(vecinos.get(`${b.id}:${pb.id}`) ?? []), { equipo: a, puerto: pa, conexion: c }]);
  }
  const deRol = (rol: Rol) => equipos.filter(e => e.ficha.rol === rol);
  const conPuerto = (tipo: Puerto['tipo'], sentido: Puerto['sentido'], salvo: Equipo) =>
    equipos.filter(e => e !== salvo && e.ficha.puertos.some(p => p.tipo === tipo && p.sentido === sentido));
  const ordenados = (roles: Rol[]) => roles.flatMap(rol => deRol(rol).sort((a, b) => nombre(a).localeCompare(nombre(b))));
  const magnitudes = calcularMagnitudes(catalogo, dispositivos, conexiones);

  const pasos: PasoRecomendado[] = [];
  // las notas de un mismo modelo salen una vez, con todos sus equipos
  const notas = new Map<string, PasoRecomendado>();
  const agregarNota = (e: Equipo, fase: FaseRecomendacion, nota: NonNullable<Instalacion['notas']>[number] | { texto: string; fuente: string; porQue?: string; peligro?: Peligro }) => {
    const clave = `${fase}|${nota.fuente}|${nota.texto}`;
    const previa = notas.get(clave);
    if (previa) { previa.equipos.push(e.id); return; }
    const paso: PasoRecomendado = { id: `nota-${notas.size}`, fase, texto: nota.texto, porQue: nota.porQue, peligro: nota.peligro, fuente: nota.fuente, estado: 'info', equipos: [e.id] };
    notas.set(clave, paso);
    pasos.push(paso);
  };

  const grupos = (e: Equipo): { puertos: Puerto[]; fuente: string }[] => {
    const inst = e.ficha.instalacion;
    if (inst?.ordenConexion) {
      return inst.ordenConexion.map(ids => ({
        puertos: ids.map(id => e.ficha.puertos.find(p => p.id === id)).filter((p): p is Puerto => !!p),
        fuente: inst.fuenteOrden ?? e.ficha.fidelidad.fuente,
      }));
    }
    const plantilla = PLANTILLAS[e.ficha.rol];
    if (!plantilla) return [];
    return plantilla.tipos.map(tipo => ({ puertos: e.ficha.puertos.filter(p => p.tipo === tipo), fuente: plantilla.fuente }))
      .filter(g => g.puertos.length);
  };

  const conNotas = new Set<string>();
  const notasBateria = (b: Equipo) => {
    if (conNotas.has(b.id)) return;
    conNotas.add(b.id);
    for (const nota of b.ficha.instalacion?.notas ?? []) if (nota.fase === 'conectar') agregarNota(b, 'conectar', nota);
  };

  // ---- preparar ----
  const paneles = deRol('panel-fv');
  if (paneles.length && deRol('controlador-mppt').length) {
    pasos.push({ id: 'cubrir-paneles', fase: 'preparar', estado: 'info', peligro: 'voltaje-fv', equipos: paneles.map(p => p.id),
      texto: 'Cubre los paneles o abre su interruptor antes de cablear.',
      porQue: 'Un panel da voltaje en cuanto le llega luz, aunque no esté conectado a nada.',
      fuente: 'Manual EPEVER XTRA-N, 2.4 · Manual EPEVER Tracer AN, 2.5' });
  }
  const conOrden = ordenados(ORDEN_CONECTAR);
  // las notas de los demás equipos (baterías, radios, routers) van después de las de quien marca el orden
  const resto = equipos.filter(e => !conOrden.includes(e)).sort((a, b) => Number(b.ficha.rol === 'bateria') - Number(a.ficha.rol === 'bateria'));
  for (const e of [...conOrden, ...resto]) for (const nota of e.ficha.instalacion?.notas ?? []) if (nota.fase === 'preparar') agregarNota(e, 'preparar', nota);

  // ---- conectar ----
  for (const e of conOrden) {
    const inst = e.ficha.instalacion;
    const hechos: { paso: PasoRecomendado; etiqueta: string; primero?: number; falta: boolean }[] = [];
    for (const [n, grupo] of grupos(e).entries()) {
      const tipo = grupo.puertos[0].tipo, sentido = grupo.puertos[0].sentido;
      const conectados = grupo.puertos.flatMap(p => vecinos.get(`${e.id}:${p.id}`) ?? []);
      // un par + y − está completo con los dos cables; varias tomas iguales, con una sola
      const usado = (p: Puerto) => vecinos.has(`${e.id}:${p.id}`);
      const completo = grupo.puertos.some(p => p.polaridad) ? grupo.puertos.every(usado) : grupo.puertos.some(usado);
      const otros = [...new Set(conectados.map(v => v.equipo))];
      const contraparte = contraparteDe(e, tipo, sentido, conPuerto, deRol);
      if (!contraparte) continue;
      const candidatos = contraparte.candidatos;
      if (!conectados.length && contraparte.opcional && !candidatos.length) continue;
      const lado = `${etiqueta(grupo.puertos)} de ${nombre(e)}`;
      // un borne opcional sin usar (LOAD, salida CA, LAN) solo dice dónde va en el orden; no cuenta como pendiente
      let estado: EstadoPaso = completo ? 'hecho' : contraparte.opcional && !conectados.length ? 'info' : 'pendiente';
      let texto = conectados.length
        ? `${lista(otros.map(nombre))} → ${lado}.`
        : `Conecta ${contraparte.que} a ${lado}${candidatos.length ? ` (${lista(candidatos.map(nombre))})` : ' (aún no está en el lienzo)'}.`;
      const fuentes = [grupo.fuente];
      const porQue = tipo === 'bateria' && e.ficha.rol !== 'controlador-mppt' ? undefined : POR_QUE[tipo];
      const extras: string[] = [];
      for (const v of conectados) {
        const propio = grupo.puertos.find(p => v.conexion.desde === e.id ? p.id === v.conexion.puertoDesde : p.id === v.conexion.puertoHacia)!;
        const r = validarConexion({ modelo: e.ficha, puerto: propio, equipoId: e.id, ajustes: e.ajustes },
          { modelo: v.equipo.ficha, puerto: v.puerto, equipoId: v.equipo.id, ajustes: v.equipo.ajustes });
        // en el controlador, el perfil de la batería tiene su propio paso justo después
        const bloqueo = r.hallazgos.find(h => h.nivel === 'BLOQUEO' && !(h.codigo === 'PERFIL_BATERIA' && e.ficha.rol === 'controlador-mppt'));
        if (bloqueo) {
          estado = 'revisar';
          if (!extras.includes(bloqueo.mensaje)) extras.push(bloqueo.mensaje);
        }
        if (e.ficha.rol === 'inversor' && tipo === 'bateria' && v.puerto.tipo === 'carga-cd') {
          estado = 'revisar';
          extras.push(`Va directo a la batería, no a la salida ${etiqueta([v.puerto])} de ${nombre(v.equipo)}.`);
        }
      }
      const fusible = inst?.fusible;
      if (fusible && grupo.puertos.some(p => fusible.puertos.includes(p.id))) {
        const imax = Math.max(...grupo.puertos.map(p => p.imax ?? 0));
        if (imax > 0) {
          const distancia = fusible.distanciaMaxMm ? ` a no más de ${fusible.distanciaMaxMm / 10} cm de la batería` : '';
          extras.push(`Pon un fusible de ${Math.round(imax * fusible.factor[0])} a ${Math.round(imax * fusible.factor[1])} A${distancia} y déjalo abierto.`);
          fuentes.push(fusible.fuente);
        }
      }
      if (tipo === 'FV') {
        const vmax = Math.max(...grupo.puertos.map(p => p.vmax ?? 0));
        const voc = magnitudes.get(e.id)?.vocEntrada;
        if (vmax > 0 && voc !== undefined && completo) {
          if (voc > vmax) estado = 'revisar';
          extras.push(`Voc del arreglo: ${voc.toFixed(1)} V, ${voc > vmax ? 'pasa' : 'dentro'} del máximo de ${vmax} V del controlador.`);
        } else if (vmax > 0) {
          const vocPanel = paneles.map(p => p.ficha.puertos.find(q => q.tipo === 'FV')?.voc).find(v => v !== undefined);
          extras.push(vocPanel ? `Cada panel da ${vocPanel} V de Voc; en serie se suman y no deben pasar ${vmax} V. En frío el Voc sube: deja margen.`
            : `En serie, la suma del Voc de los paneles no debe pasar ${vmax} V.`);
        }
      }
      let destinos: BorneRecomendado[] | undefined;
      if (!completo && candidatos.length) {
        destinos = destinosDe(e, grupo.puertos, candidatos, vecinos, opciones.noDisponibles);
        // solo por las marcas de campo no queda dónde conectar: se dice, para no buscar un borne que no sirve
        if (!destinos && opciones.noDisponibles?.size && destinosDe(e, grupo.puertos, candidatos, vecinos))
          extras.push(`Los bornes libres de ${lista(candidatos.map(nombre))} que sirven están marcados como No funciona o Deshabilitado.`);
      }
      const nuevo = paso(`${e.id}-${n}`, 'conectar', texto, extras, porQue, tipo === 'FV' ? 'voltaje-fv' : undefined, fuentes, estado, e, grupo.puertos, conectados);
      if (destinos) nuevo.destinos = destinos;
      const fechas = conectados.map(v => v.conexion.creadoEn).filter((t): t is number => typeof t === 'number');
      hechos.push({ paso: nuevo, etiqueta: etiqueta(grupo.puertos), primero: fechas.length ? Math.min(...fechas) : undefined,
        falta: !completo && !contraparte.opcional });
      pasos.push(nuevo);
      if (tipo === 'bateria' && e.ficha.rol === 'controlador-mppt') {
        const perfil = pasoPerfil(e, otros, deRol('bateria'), nombre);
        if (perfil) {
          const { ajuste, opcion, ...pasoDePerfil } = perfil;
          pasos.push(pasoDePerfil);
          // en campo se programa con la batería ya puesta, pero el lienzo bloquea ese cable si el perfil no coincide
          if (pasoDePerfil.estado === 'pendiente' && nuevo.estado === 'pendiente' && ajuste) {
            nuevo.texto += ` En el lienzo, antes cambia su ${ajuste} a «${opcion}» (toca dos veces el controlador): con otro perfil el cable queda bloqueado.`;
          }
        }
        // lo que dice el manual de la batería se lee junto al paso que la conecta
        const baterias = otros.filter(o => o.ficha.rol === 'bateria');
        for (const b of baterias.length ? baterias : contraparte.candidatos) notasBateria(b);
      }
    }
    marcarFueraDeOrden(hechos);
    for (const nota of inst?.notas ?? []) if (nota.fase === 'conectar') agregarNota(e, 'conectar', nota);
  }
  for (const b of deRol('bateria')) notasBateria(b);
  for (const e of resto) if (e.ficha.rol !== 'bateria') for (const nota of e.ficha.instalacion?.notas ?? []) if (nota.fase === 'conectar') agregarNota(e, 'conectar', nota);

  // ---- energizar ----
  for (const e of conOrden) {
    const encendido = e.ficha.instalacion?.encendido;
    if (encendido) agregarNota(e, 'energizar', { texto: encendido.pasos.join(' '), fuente: encendido.fuente });
  }

  // ---- desconectar ----
  const energiaAntes = resolverEnergia(catalogo, dispositivos, conexiones).equipos;
  for (const e of ordenados(ORDEN_DESCONECTAR)) {
    const sinEsteEquipo = conexiones.filter(c => c.desde !== e.id && c.hacia !== e.id);
    const energiaDespues = resolverEnergia(catalogo, dispositivos, sinEsteEquipo).equipos;
    // sin controlador o cargador la batería solo deja de cargarse: lo demás sigue encendido mientras le dure la carga
    const soloCarga = e.ficha.rol === 'controlador-mppt' || e.ficha.rol === 'cargador';
    const apagados = soloCarga ? [] : equipos.filter(o => o !== e && tieneEnergia(energiaAntes.get(o.id)) && !tieneEnergia(energiaDespues.get(o.id)));
    const sinEnergia = apagados.map(nombre), sinEnergiaIds = apagados.map(o => o.id);
    const apagado = e.ficha.instalacion?.apagado;
    const quitar = [...grupos(e)].reverse().filter(g => g.puertos.some(p => vecinos.has(`${e.id}:${p.id}`)));
    if (!apagado && !quitar.length) continue;
    const textos = [...(apagado?.pasos ?? []), ...(quitar.length ? [`Quita en este orden: ${quitar.map(g => etiqueta(g.puertos)).join(', ')}.`] : [])];
    pasos.push({ id: `desconectar-${e.id}`, fase: 'desconectar', estado: 'info', equipos: [e.id], sinEnergia, sinEnergiaIds,
      peligro: soloCarga && deRol('bateria').length ? 'descarga' : undefined,
      texto: `${nombre(e)}: ${textos.join(' ')}`,
      porQue: quitar.length > 1 ? 'Se desconecta al revés de como se conectó: lo último que entró es lo primero que sale.' : undefined,
      fuente: [...new Set([apagado?.fuente, quitar[0]?.fuente].filter((f): f is string => !!f))].join(' · ') || undefined });
  }

  const pendientes = pasos.filter(p => p.fase === 'conectar' && (p.estado === 'pendiente' || p.estado === 'revisar')).length;
  return { pasos, pendientes, vacio: equipos.length === 0 };
}

/**
 * Un grupo que ya tiene cable cuando uno anterior del mismo equipo falta, o se dibujó antes que él,
 * se marca fuera de orden. Solo avisa: el cable sigue contando como hecho.
 */
function marcarFueraDeOrden(grupos: { paso: PasoRecomendado; etiqueta: string; primero?: number; falta: boolean }[]) {
  for (const [j, tarde] of grupos.entries()) {
    if (tarde.paso.estado === 'info' || tarde.paso.equipos.length < 2) continue;
    const antes = grupos.slice(0, j).find(g => g.falta
      || (g.primero !== undefined && tarde.primero !== undefined && tarde.primero < g.primero));
    if (!antes) continue;
    tarde.paso.fueraDeOrden = true;
    tarde.paso.texto += ` Lo conectaste antes que ${antes.etiqueta}: en campo, primero va ${antes.etiqueta}.`;
  }
}

/** Bornes libres de un equipo candidato que encajan con el grupo: mismo tipo (o su pareja) y misma polaridad. */
function destinosDe(e: Equipo, puertos: Puerto[], candidatos: Equipo[], vecinos: Map<string, unknown[]>,
  noDisponibles?: ReadonlySet<string>): BorneRecomendado[] | undefined {
  const pareja = (p: Puerto) => (q: Puerto) => {
    const tipo = p.tipo === 'poe-out' ? q.tipo === 'poe-in' : p.tipo === 'datos' ? q.tipo === 'datos' : q.tipo === p.tipo;
    const sentido = p.sentido === 'bidireccional' || q.sentido === 'bidireccional' || p.sentido !== q.sentido;
    return tipo && sentido && (!p.polaridad || q.polaridad === p.polaridad);
  };
  for (const c of candidatos) {
    if (c === e) continue;
    // el borne de una batería admite varias zapatas: sigue libre aunque ya tenga cable
    const libres = c.ficha.puertos.filter(q => (vecinos.get(`${c.id}:${q.id}`)?.length ?? 0) < cablesMaximos(c.ficha, q) &&
      !noDisponibles?.has(`${c.id}:${q.id}`));
    // un par + y − necesita los dos; varias tomas iguales, con una basta
    const necesarios = puertos.some(p => p.polaridad) ? puertos : puertos.slice(0, 1);
    const elegidos = necesarios.map(p => libres.find(pareja(p)));
    if (elegidos.every(Boolean)) return elegidos.map(q => ({ equipo: c.id, puerto: q!.id }));
  }
  return undefined;
}

function paso(id: string, fase: FaseRecomendacion, texto: string, extras: string[], porQue: string | undefined, peligro: Peligro | undefined,
  fuentes: string[], estado: EstadoPaso, e: Equipo, puertos: Puerto[], conectados: { equipo: Equipo }[]): PasoRecomendado {
  return { id, fase, texto: [texto, ...extras].join(' '), porQue, peligro, fuente: [...new Set(fuentes)].join(' · '), estado,
    equipos: [e.id, ...new Set(conectados.map(v => v.equipo.id))], puertos: puertos.map(p => ({ equipo: e.id, puerto: p.id })) };
}

/** Qué va del otro lado de un grupo de bornes, y qué equipos del lienzo sirven. */
function contraparteDe(e: Equipo, tipo: Puerto['tipo'], sentido: Puerto['sentido'],
  conPuerto: (tipo: Puerto['tipo'], sentido: Puerto['sentido'], salvo: Equipo) => Equipo[], deRol: (rol: Rol) => Equipo[]) {
  switch (tipo) {
    case 'bateria': return { que: 'la batería', candidatos: deRol('bateria'), opcional: false };
    case 'FV': return { que: 'los paneles', candidatos: deRol('panel-fv'), opcional: false };
    case 'carga-cd': return sentido === 'salida' ? { que: 'la carga de CD (si la hay)', candidatos: conPuerto('carga-cd', 'entrada', e), opcional: true } : undefined;
    case 'ac': return sentido === 'salida'
      ? { que: 'las cargas de CA', candidatos: conPuerto('ac', 'entrada', e).filter(o => o.ficha.rol !== 'cargador'), opcional: true }
      : { que: 'la CA (contacto, regleta o línea CFE)', candidatos: conPuerto('ac', 'salida', e), opcional: false };
    case 'poe-out': {
      const poe = conPuerto('poe-in', 'entrada', e), radios = poe.filter(o => o.ficha.rol === 'radio');
      return { que: 'el radio', candidatos: radios.length ? radios : poe, opcional: false };
    }
    case 'datos': return { que: 'la red (router o switch)', candidatos: [...deRol('router'), ...deRol('switch')], opcional: true };
    default: return undefined;
  }
}

/** El controlador se programa con la química de su batería antes de que lleguen los paneles. */
function pasoPerfil(e: Equipo, conectadas: Equipo[], baterias: Equipo[], nombre: (e: Equipo) => string): (PasoRecomendado & { ajuste?: string; opcion?: string }) | undefined {
  const ajuste = e.ficha.ajustes?.find(a => a.opciones.some(o => o.quimicas?.length));
  const bateria = conectadas.find(o => o.ficha.rol === 'bateria' && o.ficha.quimica) ?? baterias.find(o => o.ficha.quimica);
  const quimica = bateria?.ficha.quimica;
  if (!ajuste || !bateria || !quimica) return undefined;
  const opcion = ajuste.opciones.find(o => o.quimicas?.includes(quimica));
  const actual = e.ajustes?.[ajuste.id] ?? ajuste.defecto;
  const fuente = quimica === 'LiFePO4' ? 'Manual EPCOM LiFePO4, §4' : e.ficha.instalacion?.fuenteOrden ?? e.ficha.fidelidad.fuente;
  const base = { id: `${e.id}-perfil`, fase: 'conectar' as const, fuente, equipos: [e.id, bateria.id],
    porQue: 'Cada química se carga a otro voltaje: con el perfil equivocado la batería no se llena o se daña.' };
  if (!opcion) return { ...base, estado: 'revisar', peligro: 'sobrecarga', texto: `${nombre(e)} no tiene perfil para baterías ${quimica}.` };
  return { ...base, ajuste: ajuste.nombre, opcion: opcion.etiqueta, estado: actual === opcion.valor ? 'hecho' : 'pendiente',
    texto: `Programa ${nombre(e)} en perfil «${opcion.etiqueta}» (${nombre(bateria)}) antes de conectar los paneles.` };
}
