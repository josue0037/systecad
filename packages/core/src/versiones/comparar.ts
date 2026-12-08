// Compara dos versiones de un nodo (el JSON que exporta Archivo / guarda Mis
// nodos) y dice qué cambió, pieza por pieza y por id. Lo usan el historial de
// nodos compartidos (resumen de cada versión) y la revisión de propuestas
// (qué marcar en el diagrama). No depende de la app: recibe registros sueltos.
//
// No cuenta como cambio: mover una pieza en el lienzo (x, y), las fotos, la
// fecha interna de un cable ni el color automático de un cable (el que sale de su tipo).

export type PiezaNodo = 'equipo' | 'cable' | 'contenedor' | 'edificio' | 'diagrama';
export type TipoCambio =
  | 'agregado' | 'quitado' | 'reemplazado' | 'movido' | 'reconectado'
  | 'cambiado' | 'marcado' | 'desmarcado';
/** Cómo se pinta la pieza en el diagrama al comparar. */
export type MarcaComparacion = 'agregado' | 'quitado' | 'cambiado';

export interface CambioNodo {
  tipo: TipoCambio;
  pieza: PiezaNodo;
  /** Id de la pieza (en `quitado`, el de la versión anterior). */
  id: string;
  /** Nombre legible de la pieza, p. ej. "Switch CRS326 (Rack 1)". */
  nombre: string;
  /** Qué dato cambió: "Número de serie", "Puerto eth3", "IP"… */
  campo?: string;
  antes?: string;
  despues?: string;
  /** La línea para el historial. */
  texto: string;
}

export interface ComparacionNodo {
  cambios: CambioNodo[];
  /** Por pieza e id: qué marca lleva en el diagrama. */
  marcas: Record<PiezaNodo, Record<string, MarcaComparacion>>;
}

/** Nombres legibles que solo conoce quien tiene el catálogo; sin ellos se usan los ids. */
export interface NombresComparacion {
  modelo?: (modelId: string) => string | undefined;
  tipoCable?: (cableTypeId: string) => string | undefined;
  tipoContenedor?: (typeId: string) => string | undefined;
  protocolo?: (protocolId: string) => string | undefined;
}

type Registro = Record<string, unknown>;
type Mapa = Record<string, Registro>;

interface Datos { diagram: Registro; buildings: Mapa; containers: Mapa; devices: Mapa; connections: Mapa }

const esObjeto = (v: unknown): v is Registro => !!v && typeof v === 'object' && !Array.isArray(v);
const mapa = (v: unknown): Mapa => (esObjeto(v) ? Object.fromEntries(Object.entries(v).filter(([, x]) => esObjeto(x))) as Mapa : {});
const txt = (v: unknown): string => (v === undefined || v === null ? '' : typeof v === 'string' ? v.trim() : String(v));

/** Acepta el archivo exportado ({ formato, datos }) o directamente `datos`. */
export function datosDeNodo(entrada: unknown): Datos {
  let v = entrada;
  if (typeof v === 'string') { try { v = JSON.parse(v); } catch { v = {}; } }
  const d = esObjeto(v) && esObjeto(v.datos) ? v.datos : esObjeto(v) ? v : {};
  return {
    diagram: esObjeto(d.diagram) ? d.diagram : {},
    buildings: mapa(d.buildings),
    containers: mapa(d.containers),
    devices: mapa(d.devices),
    connections: mapa(d.connections),
  };
}

const ESTADO_MARCA: Record<string, string> = { 'no-funciona': 'No funciona', deshabilitado: 'Deshabilitado' };
const ESTADO_EQUIPO: Record<string, string> = { operativo: 'Operativo', mantenimiento: 'Mantenimiento', falla: 'Falla', retirado: 'Retirado' };

/** "No funciona: sin señal (2.1 V)" */
function describirMarca(m: unknown): string {
  if (!esObjeto(m)) return '';
  const partes = [ESTADO_MARCA[txt(m.estado)] ?? txt(m.estado)];
  const extra = [txt(m.motivo), esObjeto(m.medicion) ? `${txt(m.medicion.valor)} ${txt(m.medicion.unidad)}` : ''].filter(Boolean);
  return extra.length ? `${partes[0]}: ${extra.join(', ')}` : partes[0];
}
const mismaMarca = (a: unknown, b: unknown) => describirMarca(a) === describirMarca(b) && txt(esObjeto(a) ? a.nota : '') === txt(esObjeto(b) ? b.nota : '');

function describirMontaje(m: unknown): string {
  if (!esObjeto(m)) return '';
  if (typeof m.u === 'number') return `U${m.u}`;
  if (typeof m.alturaMm === 'number') return `a ${m.alturaMm} mm`;
  if (typeof m.xMm === 'number' && typeof m.yMm === 'number') return `en ${m.xMm} × ${m.yMm} mm`;
  return '';
}

export function compararNodos(antesCrudo: unknown, despuesCrudo: unknown, nombres: NombresComparacion = {}): ComparacionNodo {
  const A = datosDeNodo(antesCrudo);
  const B = datosDeNodo(despuesCrudo);
  const cambios: CambioNodo[] = [];
  const marcas: ComparacionNodo['marcas'] = { equipo: {}, cable: {}, contenedor: {}, edificio: {}, diagrama: {} };
  const marcar = (pieza: PiezaNodo, id: string, m: MarcaComparacion) => {
    // agregado/quitado pesan más que cambiado
    if (marcas[pieza][id] && m === 'cambiado') return;
    marcas[pieza][id] = m;
  };
  const anotar = (c: Omit<CambioNodo, 'texto'> & { texto?: string }) => {
    const texto = c.texto ?? (c.campo ? `${c.nombre}: ${c.campo} ${c.antes ? `«${c.antes}»` : '(vacío)'} → ${c.despues ? `«${c.despues}»` : '(vacío)'}` : c.nombre);
    cambios.push({ ...c, texto });
    marcar(c.pieza, c.id, c.tipo === 'agregado' ? 'agregado' : c.tipo === 'quitado' ? 'quitado' : 'cambiado');
  };
  const campos = (pieza: PiezaNodo, id: string, nombre: string, a: Registro, b: Registro, lista: [string, string, ((v: unknown) => string)?][]) => {
    for (const [clave, campo, ver = txt] of lista) {
      const va = ver(a[clave]);
      const vb = ver(b[clave]);
      if (va !== vb) anotar({ tipo: 'cambiado', pieza, id, nombre, campo, antes: va, despues: vb });
    }
  };

  // ── nombres ──
  const nombreEdificio = (d: Datos, id: unknown) => txt(d.buildings[txt(id)]?.name) || 'edificio sin nombre';
  const nombreContenedor = (d: Datos, id: unknown) => txt(d.containers[txt(id)]?.name) || 'contenedor sin nombre';
  const lugar = (d: Datos, e: Registro) => {
    const base = e.containerId ? nombreContenedor(d, e.containerId) : e.buildingId ? nombreEdificio(d, e.buildingId) : 'sin contenedor';
    const pos = describirMontaje(e.montaje);
    return pos ? `${base}, ${pos}` : base;
  };
  const modelo = (e: Registro) => nombres.modelo?.(txt(e.modelId)) || txt(e.modelId) || 'equipo';
  const nombreEquipo = (d: Datos, e: Registro) => `${modelo(e)} (${e.containerId ? nombreContenedor(d, e.containerId) : e.buildingId ? nombreEdificio(d, e.buildingId) : 'sin contenedor'})`;
  const punta = (d: Datos, dev: unknown, puerto: unknown) => {
    const e = d.devices[txt(dev)];
    const p = txt(puerto);
    return `${e ? modelo(e) : 'equipo quitado'}${p ? ` ${p}` : ''}`;
  };
  const tipoCable = (c: Registro) => nombres.tipoCable?.(txt(c.cableTypeId)) || txt(c.cableTypeId) || 'Cable';
  const nombreCable = (d: Datos, c: Registro) => `${tipoCable(c)} de ${punta(d, c.sourceDeviceId, c.sourcePort)} a ${punta(d, c.targetDeviceId, c.targetPort)}`;

  // ── diagrama ──
  campos('diagrama', 'diagrama', 'Nodo', A.diagram, B.diagram, [
    ['name', 'Nombre'], ['address', 'Dirección'], ['lat', 'Latitud'], ['lng', 'Longitud'], ['manualStatusOverride', 'Estado forzado'],
  ]);

  // ── edificios ──
  for (const [id, a] of Object.entries(A.buildings)) {
    const b = B.buildings[id];
    if (!b) { anotar({ tipo: 'quitado', pieza: 'edificio', id, nombre: nombreEdificio(A, id), texto: `Se quitó el edificio ${nombreEdificio(A, id)}` }); continue; }
    campos('edificio', id, `Edificio ${nombreEdificio(B, id)}`, a, b, [
      ['name', 'Nombre'], ['location', 'Ubicación'], ['address', 'Dirección'], ['indications', 'Indicaciones'],
    ]);
  }
  for (const id of Object.keys(B.buildings)) {
    if (!A.buildings[id]) anotar({ tipo: 'agregado', pieza: 'edificio', id, nombre: nombreEdificio(B, id), texto: `Se agregó el edificio ${nombreEdificio(B, id)}` });
  }

  // ── contenedores ──
  const tipoContenedor = (c: Registro) => nombres.tipoContenedor?.(txt(c.typeId)) || txt(c.typeId);
  for (const [id, a] of Object.entries(A.containers)) {
    const b = B.containers[id];
    if (!b) { anotar({ tipo: 'quitado', pieza: 'contenedor', id, nombre: nombreContenedor(A, id), texto: `Se quitó ${nombreContenedor(A, id)}` }); continue; }
    const nombre = nombreContenedor(B, id);
    if (txt(a.buildingId) !== txt(b.buildingId)) {
      const de = a.buildingId ? nombreEdificio(A, a.buildingId) : 'fuera de edificio';
      const a2 = b.buildingId ? nombreEdificio(B, b.buildingId) : 'fuera de edificio';
      anotar({ tipo: 'movido', pieza: 'contenedor', id, nombre, campo: 'Ubicación', antes: de, despues: a2, texto: `${nombre} pasó de ${de} a ${a2}` });
    }
    campos('contenedor', id, nombre, a, b, [
      ['name', 'Nombre'], ['typeId', 'Tipo', v => (v ? tipoContenedor({ typeId: v }) : '')], ['estructura', 'Estructura'],
      ['inventoryNumber', 'Número de inventario'], ['observations', 'Observaciones'],
    ]);
  }
  for (const id of Object.keys(B.containers)) {
    if (!A.containers[id]) anotar({ tipo: 'agregado', pieza: 'contenedor', id, nombre: nombreContenedor(B, id), texto: `Se agregó ${nombreContenedor(B, id)}` });
  }

  // ── equipos ──
  const quitados = Object.keys(A.devices).filter(id => !B.devices[id]);
  const agregados = Object.keys(B.devices).filter(id => !A.devices[id]);
  // un equipo quitado y otro agregado en el mismo lugar = reemplazo (cuando es uno por uno en ese lugar)
  const clave = (e: Registro) => `${txt(e.containerId)}|${txt(e.buildingId)}|${describirMontaje(e.montaje)}`;
  const reemplazos = new Map<string, string>();
  for (const q of quitados) {
    const mismos = (ids: string[], d: Datos) => ids.filter(i => clave(d.devices[i]) === clave(A.devices[q]));
    const qs = mismos(quitados, A);
    const as = mismos(agregados, B);
    if (qs.length === 1 && as.length === 1) reemplazos.set(q, as[0]);
  }
  const reemplazantes = new Set(reemplazos.values());
  for (const q of quitados) {
    const a = A.devices[q];
    const nuevo = reemplazos.get(q);
    if (nuevo) {
      const b = B.devices[nuevo];
      anotar({ tipo: 'reemplazado', pieza: 'equipo', id: nuevo, nombre: nombreEquipo(B, b), campo: 'Equipo', antes: modelo(a), despues: modelo(b),
        texto: `Se cambió ${modelo(a)} por ${modelo(b)} en ${lugar(B, b)}` });
      marcar('equipo', q, 'quitado');
      marcar('equipo', nuevo, 'agregado');
    } else {
      anotar({ tipo: 'quitado', pieza: 'equipo', id: q, nombre: nombreEquipo(A, a), texto: `Se quitó ${modelo(a)} de ${lugar(A, a)}` });
    }
  }
  for (const id of agregados) {
    if (reemplazantes.has(id)) continue;
    const b = B.devices[id];
    anotar({ tipo: 'agregado', pieza: 'equipo', id, nombre: nombreEquipo(B, b), texto: `Se agregó ${modelo(b)} en ${lugar(B, b)}` });
  }
  for (const [id, a] of Object.entries(A.devices)) {
    const b = B.devices[id];
    if (!b) continue;
    const nombre = nombreEquipo(B, b);
    if (txt(a.modelId) !== txt(b.modelId)) {
      anotar({ tipo: 'reemplazado', pieza: 'equipo', id, nombre, campo: 'Equipo', antes: modelo(a), despues: modelo(b), texto: `Se cambió ${modelo(a)} por ${modelo(b)} en ${lugar(B, b)}` });
    }
    // por ids: renombrar el rack no mueve sus equipos
    const donde = (e: Registro) => `${txt(e.containerId)}|${txt(e.buildingId)}|${describirMontaje(e.montaje)}`;
    const la = lugar(A, a);
    const lb = lugar(B, b);
    if (donde(a) !== donde(b)) anotar({ tipo: 'movido', pieza: 'equipo', id, nombre, campo: 'Ubicación', antes: la, despues: lb, texto: `${modelo(b)} pasó de ${la} a ${lb}` });
    campos('equipo', id, nombre, a, b, [
      ['serialNumber', 'Número de serie'], ['locationNote', 'Nota de ubicación'], ['notes', 'Notas'], ['observations', 'Observaciones'],
    ]);
    if (txt(a.status) !== txt(b.status)) {
      const motivo = esObjeto(b.estadoCambio) ? txt(b.estadoCambio.motivo) : '';
      const ea = ESTADO_EQUIPO[txt(a.status)] ?? txt(a.status);
      const eb = ESTADO_EQUIPO[txt(b.status)] ?? txt(b.status);
      anotar({ tipo: 'cambiado', pieza: 'equipo', id, nombre, campo: 'Estado', antes: ea, despues: eb,
        texto: `${nombre}: estado ${ea} → ${eb}${motivo ? ` (${motivo})` : ''}` });
    }
    // configuración (IP, máscara…): lista de { key, value }
    const config = (e: Registro) => new Map((Array.isArray(e.config) ? e.config : []).filter(esObjeto).map(c => [txt(c.key), txt(c.value)] as const));
    const ca = config(a);
    const cb = config(b);
    for (const k of new Set([...ca.keys(), ...cb.keys()])) {
      if (!k || (ca.get(k) ?? '') === (cb.get(k) ?? '')) continue;
      anotar({ tipo: 'cambiado', pieza: 'equipo', id, nombre, campo: k, antes: ca.get(k) ?? '', despues: cb.get(k) ?? '' });
    }
    // ajustes de la ficha (p. ej. voltaje elegido)
    const aa = esObjeto(a.ajustes) ? a.ajustes : {};
    const ab = esObjeto(b.ajustes) ? b.ajustes : {};
    for (const k of new Set([...Object.keys(aa), ...Object.keys(ab)])) {
      if (txt(aa[k]) !== txt(ab[k])) anotar({ tipo: 'cambiado', pieza: 'equipo', id, nombre, campo: `Ajuste ${k}`, antes: txt(aa[k]), despues: txt(ab[k]) });
    }
    // puertos agregados a mano
    const puertos = (e: Registro) => new Set((Array.isArray(e.ports) ? e.ports : []).filter(esObjeto).map(p => txt(p.name) || txt(p.id)));
    const pa = puertos(a);
    const pb = puertos(b);
    for (const p of pb) if (!pa.has(p)) anotar({ tipo: 'cambiado', pieza: 'equipo', id, nombre, campo: 'Puertos', antes: '', despues: p, texto: `${nombre}: se agregó el puerto ${p}` });
    for (const p of pa) if (!pb.has(p)) anotar({ tipo: 'cambiado', pieza: 'equipo', id, nombre, campo: 'Puertos', antes: p, despues: '', texto: `${nombre}: se quitó el puerto ${p}` });
    // puertos y bornes marcados
    const ma = esObjeto(a.puertosEstado) ? a.puertosEstado : {};
    const mb = esObjeto(b.puertosEstado) ? b.puertosEstado : {};
    for (const p of new Set([...Object.keys(ma), ...Object.keys(mb)])) {
      if (mb[p] && !ma[p]) anotar({ tipo: 'marcado', pieza: 'equipo', id, nombre, campo: `Puerto ${p}`, antes: '', despues: describirMarca(mb[p]), texto: `${nombre}: puerto ${p} ${describirMarca(mb[p])}` });
      else if (ma[p] && !mb[p]) anotar({ tipo: 'desmarcado', pieza: 'equipo', id, nombre, campo: `Puerto ${p}`, antes: describirMarca(ma[p]), despues: '', texto: `${nombre}: puerto ${p} ya funciona (antes ${describirMarca(ma[p])})` });
      else if (!mismaMarca(ma[p], mb[p])) anotar({ tipo: 'marcado', pieza: 'equipo', id, nombre, campo: `Puerto ${p}`, antes: describirMarca(ma[p]), despues: describirMarca(mb[p]) });
    }
  }

  // ── cables ──
  for (const [id, a] of Object.entries(A.connections)) {
    const b = B.connections[id];
    if (!b) { anotar({ tipo: 'quitado', pieza: 'cable', id, nombre: nombreCable(A, a), texto: `Se quitó el cable ${nombreCable(A, a)}` }); continue; }
    const nombre = nombreCable(B, b);
    const extremos = (d: Datos, c: Registro) => [punta(d, c.sourceDeviceId, c.sourcePort), punta(d, c.targetDeviceId, c.targetPort)];
    const [oa, da] = extremos(A, a);
    const [ob, db] = extremos(B, b);
    const mismosEquipos = txt(a.sourceDeviceId) === txt(b.sourceDeviceId) && txt(a.targetDeviceId) === txt(b.targetDeviceId) &&
      txt(a.sourcePort) === txt(b.sourcePort) && txt(a.targetPort) === txt(b.targetPort);
    if (!mismosEquipos) {
      anotar({ tipo: 'reconectado', pieza: 'cable', id, nombre, campo: 'Conexión', antes: `${oa} a ${da}`, despues: `${ob} a ${db}`,
        texto: `${tipoCable(b)} de ${ob} ahora va a ${db} (antes de ${oa} a ${da})` });
    }
    // el color solo cuenta si alguien lo eligió a mano (si no, sale del tipo de cable)
    const color = (c: Registro) => (c.colorManual ? txt(c.color) : '');
    campos('cable', id, nombre, a, b, [
      ['cableTypeId', 'Tipo', v => (v ? (nombres.tipoCable?.(txt(v)) || txt(v)) : '')],
      ['protocolId', 'Protocolo', v => (v ? (nombres.protocolo?.(txt(v)) || txt(v)) : '')],
      ['physicalLabel', 'Etiqueta'], ['name', 'Nombre'],
    ]);
    if (color(a) !== color(b)) anotar({ tipo: 'cambiado', pieza: 'cable', id, nombre, campo: 'Color', antes: color(a) || 'el de su tipo', despues: color(b) || 'el de su tipo' });
    if (!mismaMarca(a.estado, b.estado)) {
      const ea = describirMarca(a.estado);
      const eb = describirMarca(b.estado);
      anotar({ tipo: eb ? 'marcado' : 'desmarcado', pieza: 'cable', id, nombre, campo: 'Estado', antes: ea, despues: eb,
        texto: eb ? `Cable ${nombre}: ${eb}` : `Cable ${nombre} ya funciona (antes ${ea})` });
    }
  }
  for (const [id, b] of Object.entries(B.connections)) {
    if (!A.connections[id]) anotar({ tipo: 'agregado', pieza: 'cable', id, nombre: nombreCable(B, b), texto: `Se agregó el cable ${nombreCable(B, b)}` });
  }

  return { cambios, marcas };
}

/** Una línea para la lista de versiones: "2 equipos, 3 cables y 1 puerto". */
export function resumirCambios(cambios: CambioNodo[]): string {
  if (!cambios.length) return 'Sin cambios';
  const cuenta: Record<PiezaNodo, Set<string>> = { equipo: new Set(), cable: new Set(), contenedor: new Set(), edificio: new Set(), diagrama: new Set() };
  for (const c of cambios) cuenta[c.pieza].add(c.id);
  const nombres: [PiezaNodo, string, string][] = [
    ['equipo', 'equipo', 'equipos'], ['cable', 'cable', 'cables'], ['contenedor', 'contenedor', 'contenedores'],
    ['edificio', 'edificio', 'edificios'], ['diagrama', 'dato del nodo', 'datos del nodo'],
  ];
  const partes = nombres.filter(([p]) => cuenta[p].size).map(([p, uno, varios]) => `${cuenta[p].size} ${cuenta[p].size === 1 ? uno : varios}`);
  const lista = partes.length > 1 ? `${partes.slice(0, -1).join(', ')} y ${partes.at(-1)}` : partes[0];
  return `Cambiaron ${lista}`;
}
