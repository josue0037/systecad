import type { FichaModelo } from '../ficha';
import type { ConexionDiagrama, DispositivoDiagrama } from './magnitudes';
import type { Hallazgo } from './tipos';

/**
 * Cortocircuito entre baterías. Cada cable aislado puede verse bien (serie: + con −;
 * paralelo: + con +), pero juntos cierran un lazo sin carga. Se revisa el diagrama
 * completo: los cables unen bornes en nodos, cada batería sube su voltaje del nodo −
 * al nodo +, y si un nodo tendría que estar a dos potenciales distintos hay un corto
 * (p. ej. dos baterías cruzadas suman 24 V en un lazo que debería sumar 0 V).
 * Diferencias chicas entre voltajes nominales (12 V AGM con 12.8 V LiFePO4) no son
 * un corto directo: esas las cubren las reglas de química y mezcla del banco.
 */
/** Fracción del voltaje de la batería más chica que ya cuenta como corto. */
const TOLERANCIA = 0.25;

export function bateriasEnCorto(
  catalogo: FichaModelo[], dispositivos: DispositivoDiagrama[], conexiones: ConexionDiagrama[],
): Set<string> {
  const modelos = new Map(catalogo.map(m => [m.id, m]));
  const padre = new Map<string, string>();
  const raiz = (x: string): string => {
    let r = x;
    while (padre.has(r) && padre.get(r) !== r) r = padre.get(r)!;
    padre.set(x, r);
    return r;
  };
  for (const c of conexiones) {
    const a = raiz(`${c.desde}:${c.puertoDesde}`), b = raiz(`${c.hacia}:${c.puertoHacia}`);
    if (a !== b) padre.set(a, b);
  }
  // Cada batería es una arista del nodo − al nodo + que sube v voltios.
  const aristas = new Map<string, { bateria: string; hacia: string; v: number }[]>();
  const agregar = (desde: string, item: { bateria: string; hacia: string; v: number }) =>
    aristas.set(desde, [...(aristas.get(desde) ?? []), item]);
  for (const d of dispositivos) {
    const ficha = modelos.get(d.modeloId);
    if (ficha?.rol !== 'bateria') continue;
    const positivo = ficha.puertos.find(p => p.polaridad === '+');
    const negativo = ficha.puertos.find(p => p.polaridad === '-');
    if (!positivo || !negativo || typeof positivo.v !== 'number') continue;
    const np = raiz(`${d.id}:${positivo.id}`), nn = raiz(`${d.id}:${negativo.id}`);
    agregar(nn, { bateria: d.id, hacia: np, v: positivo.v });
    agregar(np, { bateria: d.id, hacia: nn, v: -positivo.v });
  }
  const potencial = new Map<string, number>();
  const enCorto = new Set<string>();
  for (const inicio of aristas.keys()) {
    if (potencial.has(inicio)) continue;
    potencial.set(inicio, 0);
    const cola = [inicio], visitadas: string[] = [];
    let desfase = 0, menor = Infinity;
    while (cola.length) {
      const nodo = cola.shift()!;
      for (const arista of aristas.get(nodo) ?? []) {
        visitadas.push(arista.bateria);
        menor = Math.min(menor, Math.abs(arista.v));
        const esperado = potencial.get(nodo)! + arista.v;
        const actual = potencial.get(arista.hacia);
        if (actual === undefined) { potencial.set(arista.hacia, esperado); cola.push(arista.hacia); }
        else desfase = Math.max(desfase, Math.abs(actual - esperado));
      }
    }
    if (desfase > menor * TOLERANCIA) visitadas.forEach(id => enCorto.add(id));
  }
  return enCorto;
}

/** «2 × AGM 100 Ah»: cada modelo una vez, con cuántas baterías de él quedan en corto. */
function nombresEnCorto(catalogo: FichaModelo[], dispositivos: DispositivoDiagrama[], enCorto: Set<string>): string[] {
  const modelos = new Map(catalogo.map(m => [m.id, m]));
  const cuenta = new Map<string, number>();
  for (const d of dispositivos) {
    if (!enCorto.has(d.id)) continue;
    const nombre = modelos.get(d.modeloId)?.sigla ?? d.id;
    cuenta.set(nombre, (cuenta.get(nombre) ?? 0) + 1);
  }
  return [...cuenta].map(([nombre, n]) => n > 1 ? `${n} × ${nombre}` : nombre);
}

const mensajeCorto = (nombres: string[]): Hallazgo => ({
  nivel: 'BLOQUEO',
  codigo: 'CORTOCIRCUITO',
  mensaje: `Cortocircuito entre baterías (${nombres.join(', ')}): estos cables cierran un lazo directo sin carga. ` +
    'Una batería descarga cientos de amperios al instante: se funden los cables, hay incendio y la batería puede explotar.',
  sugerencia: 'Quita el cable que cierra el lazo. En serie se une el + de una con el − de la otra una sola vez; ' +
    'en paralelo se unen + con + y − con −. Nunca las dos cosas entre las mismas baterías.',
});

/** Cables que tocan un borne de una batería en corto, con su BLOQUEO. */
export function cablesEnCorto(
  catalogo: FichaModelo[], dispositivos: DispositivoDiagrama[], conexiones: ConexionDiagrama[],
): Map<string, Hallazgo> {
  const enCorto = bateriasEnCorto(catalogo, dispositivos, conexiones);
  const resultado = new Map<string, Hallazgo>();
  if (!enCorto.size) return resultado;
  const hallazgo = mensajeCorto(nombresEnCorto(catalogo, dispositivos, enCorto));
  for (const c of conexiones) {
    if (enCorto.has(c.desde) || enCorto.has(c.hacia)) resultado.set(c.id, hallazgo);
  }
  return resultado;
}

/** BLOQUEO si los cables nuevos (uno, o los dos conductores de un plug) crean un corto que antes no existía. */
export function validarCortocircuito(
  catalogo: FichaModelo[], dispositivos: DispositivoDiagrama[], conexiones: ConexionDiagrama[], ...nuevas: ConexionDiagrama[]
): Hallazgo | null {
  const antes = bateriasEnCorto(catalogo, dispositivos, conexiones);
  const despues = bateriasEnCorto(catalogo, dispositivos, [...conexiones, ...nuevas]);
  if (![...despues].some(id => !antes.has(id))) return null;
  return mensajeCorto(nombresEnCorto(catalogo, dispositivos, despues));
}
