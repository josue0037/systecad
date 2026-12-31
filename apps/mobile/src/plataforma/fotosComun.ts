/** Rutas de foto que trae el texto de un nodo compartido. */
export function fotosDeNodo(datos: string): string[] {
  return [...new Set(datos.match(/\/api\/topologia\/foto\?id=[A-Za-z0-9-]+/g) ?? [])];
}
