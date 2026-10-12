import type { FichaModelo } from '../ficha';
import type { ConexionDiagrama, DispositivoDiagrama } from './magnitudes';
import type { Hallazgo } from './tipos';
import { nombreDeConector } from './cable-par';

type Puerto = FichaModelo['puertos'][number];

/** Bornes de batería con espárrago: admiten varias zapatas apiladas. */
const ZAPATAS_POR_BORNE_BATERIA = 4;

/** Cuántos cables admite físicamente un puerto. Un RJ45, SFP, jack, MC4 o
 *  conector RF recibe un solo cable; el borne de una batería admite varias zapatas. */
export function cablesMaximos(ficha: FichaModelo, puerto: Puerto): number {
  return ficha.rol === 'bateria' && puerto.conector.familia === 'TERMINAL' ? ZAPATAS_POR_BORNE_BATERIA : 1;
}

/** Conexiones que ya usan un puerto, opcionalmente ignorando una (la que se edita). */
export function conexionesEnPuerto<C extends ConexionDiagrama>(conexiones: C[], equipoId: string, puertoId: string, ignorar?: string): C[] {
  return conexiones.filter(c => c.id !== ignorar &&
    ((c.desde === equipoId && c.puertoDesde === puertoId) || (c.hacia === equipoId && c.puertoHacia === puertoId)));
}

const mensajeOcupado = (ficha: FichaModelo, puerto: Puerto, maximo: number): Hallazgo => ({
  nivel: 'BLOQUEO',
  codigo: 'PUERTO_OCUPADO',
  mensaje: maximo === 1
    ? `El puerto ${nombreDeConector(ficha, puerto)} ya tiene un cable. Un conector físico recibe un solo cable.`
    : `El borne ${puerto.id} ya tiene ${maximo} zapatas, el máximo que admite.`,
  sugerencia: 'Quita o cambia el cable que ya está en ese puerto, o usa otro puerto libre.',
});

/** Hallazgo de ocupación para un cable nuevo entre dos puertos, o null si ambos tienen lugar. */
export function validarOcupacion(
  conexiones: ConexionDiagrama[],
  a: { equipoId: string; ficha: FichaModelo; puerto: Puerto },
  b: { equipoId: string; ficha: FichaModelo; puerto: Puerto },
  ignorar?: string,
): Hallazgo | null {
  for (const lado of [a, b]) {
    const maximo = cablesMaximos(lado.ficha, lado.puerto);
    if (conexionesEnPuerto(conexiones, lado.equipoId, lado.puerto.id, ignorar).length >= maximo) {
      return mensajeOcupado(lado.ficha, lado.puerto, maximo);
    }
  }
  return null;
}

/** En un diagrama ya armado: cada conexión que excede la capacidad de un puerto
 *  (en orden de aparición, las primeras se conservan) recibe un BLOQUEO. */
export function puertosSobreocupados(
  catalogo: FichaModelo[],
  dispositivos: DispositivoDiagrama[],
  conexiones: ConexionDiagrama[],
): Map<string, Hallazgo> {
  const modelos = new Map(catalogo.map(m => [m.id, m]));
  const equipos = new Map(dispositivos.map(d => [d.id, d]));
  const usados = new Map<string, number>();
  const exceso = new Map<string, Hallazgo>();
  for (const c of conexiones) {
    for (const [equipoId, puertoId] of [[c.desde, c.puertoDesde], [c.hacia, c.puertoHacia]] as const) {
      const ficha = modelos.get(equipos.get(equipoId)?.modeloId ?? '');
      const puerto = ficha?.puertos.find(p => p.id === puertoId);
      if (!ficha || !puerto) continue;
      const clave = `${equipoId}:${puertoId}`;
      const cuenta = (usados.get(clave) ?? 0) + 1;
      usados.set(clave, cuenta);
      const maximo = cablesMaximos(ficha, puerto);
      if (cuenta > maximo && !exceso.has(c.id)) exceso.set(c.id, mensajeOcupado(ficha, puerto, maximo));
    }
  }
  return exceso;
}
