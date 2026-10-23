/** Modelo del catálogo tal como lo necesita el buscador. */
export interface ModeloBuscable {
  id: string;
  name: string;
  brand?: string;
  model?: string;
  /** texto extra que también se busca, por ejemplo la clasificación */
  extra?: string;
}

/** Minúsculas y sin acentos: "Batería" y "bateria" son lo mismo. */
export const normalizarBusqueda = (t: string) =>
  t.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase().trim();

/**
 * Filtra y ordena modelos por texto libre. Cada palabra debe aparecer en
 * nombre, marca, modelo, clave o texto extra ("ubiquiti 5ac"). Primero van
 * los que coinciden en marca o modelo, que es lo que trae la etiqueta del
 * equipo; después los que solo coinciden en la descripción larga.
 * Sin texto devuelve la lista tal cual.
 */
export function buscarModelos<T extends ModeloBuscable>(modelos: T[], texto: string): T[] {
  const palabras = normalizarBusqueda(texto).split(/\s+/).filter(Boolean);
  if (!palabras.length) return modelos;
  const puntuados: { m: T; puntos: number; i: number }[] = [];
  modelos.forEach((m, i) => {
    const corto = normalizarBusqueda(`${m.brand ?? ''} ${m.model ?? ''}`);
    const todo = `${corto} ${normalizarBusqueda(`${m.name} ${m.id} ${m.extra ?? ''}`)}`;
    if (!palabras.every(p => todo.includes(p))) return;
    let puntos = 0;
    for (const p of palabras) {
      if (corto.split(/[\s\-_/]+/).some(w => w.startsWith(p))) puntos += 3;
      else if (corto.includes(p)) puntos += 2;
    }
    puntuados.push({ m, puntos, i });
  });
  return puntuados.sort((a, b) => b.puntos - a.puntos || a.i - b.i).map(x => x.m);
}
