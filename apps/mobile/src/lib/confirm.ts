// Confirmación nativa de web (window.confirm); en mobile devuelve true.
export function confirmar(mensaje: string): boolean {
  if (typeof globalThis !== 'undefined') {
    const g = globalThis as unknown as { confirm?: (m: string) => boolean };
    if (typeof g.confirm === 'function') return g.confirm(mensaje);
  }
  return true;
}