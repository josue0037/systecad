import type { FichaModelo } from '../ficha';
import type { ConexionDiagrama } from './magnitudes';

type Puerto = FichaModelo['puertos'][number];
type Extremo = { ficha: FichaModelo; puerto: Puerto };

const JACK = 'DC-JACK';
const SUFIJO_OPUESTO: Record<string, string> = { '-p': '-n', '-n': '-p' };

function idOpuesto(puertoId: string): string | undefined {
  const opuesto = SUFIJO_OPUESTO[puertoId.slice(-2)];
  return opuesto ? `${puertoId.slice(0, -2)}${opuesto}` : undefined;
}

/** El otro polo del mismo conector (dc-p ↔ dc-n, out-p ↔ out-n), si existe. */
export function polaridadPar(ficha: FichaModelo, puerto: Puerto): Puerto | undefined {
  const opuesto = idOpuesto(puerto.id);
  if (!opuesto || !puerto.polaridad) return undefined;
  return ficha.puertos.find(p => p.id === opuesto && p.polaridad && p.polaridad !== puerto.polaridad);
}

const esPoloDeJack = ({ ficha, puerto }: Extremo): boolean =>
  puerto.conector.familia === JACK && polaridadPar(ficha, puerto) !== undefined;

/** Un jack es un solo punto para el usuario: cualquiera de sus polos se resuelve al positivo. */
export function poloPrincipalDeJack(ficha: FichaModelo, puerto: Puerto): Puerto {
  if (!esPoloDeJack({ ficha, puerto }) || puerto.polaridad === '+') return puerto;
  return polaridadPar(ficha, puerto) ?? puerto;
}

/** Nombre que ve el usuario: el jack es «plug CD» o «entrada CD»; lo demás conserva su id corto. */
export function nombreDeConector(ficha: FichaModelo, puerto: Puerto): string {
  if (!esPoloDeJack({ ficha, puerto })) return puerto.id;
  return puerto.sentido === 'salida' ? 'plug CD' : 'entrada CD';
}

/** La entrada de jack de un equipo cuando solo tiene una: permite conectar tocando el equipo. */
export function entradaJackUnica(ficha: FichaModelo): Puerto | undefined {
  return jackUnico(ficha, 'entrada');
}

/** El plug de un equipo cuando solo tiene uno (un eliminador): mismo atajo en sentido contrario. */
export function plugUnico(ficha: FichaModelo): Puerto | undefined {
  return jackUnico(ficha, 'salida');
}

function jackUnico(ficha: FichaModelo, sentido: Puerto['sentido']): Puerto | undefined {
  const jacks = ficha.puertos.filter(p => p.sentido === sentido && p.polaridad === '+' && esPoloDeJack({ ficha, puerto: p }));
  return jacks.length === 1 ? jacks[0] : undefined;
}

/**
 * Conductores que lleva un cable entre dos puertos. Un jack DC recibe UN cable
 * con plug que trae positivo y negativo; por eso, si algún extremo es un jack,
 * el cable arrastra también el polo opuesto de ambos lados. Entre bornes
 * sueltos cada conductor sigue siendo un cable aparte.
 */
export function conductoresDeCable(a: Extremo, b: Extremo): [Puerto, Puerto][] {
  // Plug contra entrada: no hay forma de meterlo al revés, así que da igual qué polo se tocó.
  if (esPoloDeJack(a) && esPoloDeJack(b)) {
    const pa = poloPrincipalDeJack(a.ficha, a.puerto), pb = poloPrincipalDeJack(b.ficha, b.puerto);
    return [[pa, pb], [polaridadPar(a.ficha, pa)!, polaridadPar(b.ficha, pb)!]];
  }
  const principal: [Puerto, Puerto] = [a.puerto, b.puerto];
  if (!esPoloDeJack(a) && !esPoloDeJack(b)) return [principal];
  const parA = polaridadPar(a.ficha, a.puerto), parB = polaridadPar(b.ficha, b.puerto);
  return parA && parB ? [principal, [parA, parB]] : [principal];
}

type FichaDe = (equipoId: string) => FichaModelo | undefined;

function extremos(c: ConexionDiagrama, fichaDe: FichaDe): [Extremo, Extremo] | undefined {
  const fa = fichaDe(c.desde), fb = fichaDe(c.hacia);
  const pa = fa?.puertos.find(p => p.id === c.puertoDesde), pb = fb?.puertos.find(p => p.id === c.puertoHacia);
  return fa && fb && pa && pb ? [{ ficha: fa, puerto: pa }, { ficha: fb, puerto: pb }] : undefined;
}

/** El otro conductor del mismo cable con plug, o undefined si el cable es de un solo conductor. */
export function conductorHermano<C extends ConexionDiagrama>(conexion: C, conexiones: C[], fichaDe: FichaDe): C | undefined {
  const lados = extremos(conexion, fichaDe);
  if (!lados || (!esPoloDeJack(lados[0]) && !esPoloDeJack(lados[1]))) return undefined;
  const desde = idOpuesto(conexion.puertoDesde), hacia = idOpuesto(conexion.puertoHacia);
  if (!desde || !hacia) return undefined;
  return conexiones.find(c => c.id !== conexion.id && (
    (c.desde === conexion.desde && c.hacia === conexion.hacia && c.puertoDesde === desde && c.puertoHacia === hacia) ||
    (c.desde === conexion.hacia && c.hacia === conexion.desde && c.puertoDesde === hacia && c.puertoHacia === desde)));
}

/** Entre dos jacks el cable se dibuja como un solo trazo: el conductor negativo no se pinta ni se lista. */
export function esConductorOculto<C extends ConexionDiagrama>(conexion: C, conexiones: C[], fichaDe: FichaDe): boolean {
  const lados = extremos(conexion, fichaDe);
  if (!lados || !lados.every(esPoloDeJack) || lados[0].puerto.polaridad !== '-') return false;
  return conductorHermano(conexion, conexiones, fichaDe) !== undefined;
}

const normalizar = (texto: string) => texto.toLowerCase().replace(/[^a-z0-9]/g, '');

/**
 * El eliminador de fábrica de un equipo que se alimenta por un solo jack (hEX S,
 * RB4011, TL-WR840N…): mismo fabricante, su nombre menciona el código del equipo
 * y su voltaje cabe en la entrada. Sin uno así en el catálogo, no se adivina.
 */
export function eliminadorDe(ficha: FichaModelo, catalogo: FichaModelo[]): FichaModelo | undefined {
  const entrada = entradaJackUnica(ficha);
  if (!entrada || ficha.rol === 'eliminador') return undefined;
  const codigos = ficha.modelo.split(/[\s()]+/).map(normalizar).filter(t => t.length >= 4 && /\d/.test(t));
  const [vMin, vMax] = Array.isArray(entrada.v) ? entrada.v : [entrada.v, entrada.v];
  return catalogo.find(e => {
    const plug = e.rol === 'eliminador' ? plugUnico(e) : undefined;
    const v = typeof plug?.v === 'number' ? plug.v : undefined;
    return !!plug && v !== undefined && vMin !== undefined && vMax !== undefined && v >= vMin && v <= vMax &&
      !!e.marca && !!ficha.marca && normalizar(e.marca) === normalizar(ficha.marca) && codigos.some(c => normalizar(e.modelo).includes(c));
  });
}
