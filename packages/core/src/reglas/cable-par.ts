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

/**
 * Conductores que lleva un cable entre dos puertos. Un jack DC recibe UN cable
 * con plug que trae positivo y negativo; por eso, si algún extremo es un jack,
 * el cable arrastra también el polo opuesto de ambos lados. Entre bornes
 * sueltos cada conductor sigue siendo un cable aparte.
 */
export function conductoresDeCable(a: Extremo, b: Extremo): [Puerto, Puerto][] {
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
