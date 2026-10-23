import { readdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { FichaModeloSchema } from './ficha';

// Cada JSON del catálogo debe cumplir el esquema y llamarse como su id;
// así una ficha nueva o editada a mano no llega rota a la BD ni a la beta.
const carpeta = resolve(__dirname, '../../db/catalogo/fichas');
const archivos = readdirSync(carpeta).filter(nombre => nombre.endsWith('.json')).sort();

describe('catálogo de fichas', () => {
  it('tiene fichas', () => expect(archivos.length).toBeGreaterThan(0));

  it.each(archivos)('%s cumple el esquema y su id coincide con el archivo', archivo => {
    const parse = FichaModeloSchema.safeParse(JSON.parse(readFileSync(resolve(carpeta, archivo), 'utf8')));
    if (!parse.success) throw new Error(parse.error.issues.map(i => `${i.path.join('.')}: ${i.message}`).join('\n'));
    expect(parse.data.id).toBe(archivo.replace(/\.json$/, ''));
  });
});
