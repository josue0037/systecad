import { fusionarNodos } from './fusionar';

const nodo = (devices: Record<string, unknown>, extra: Record<string, unknown> = {}) =>
  ({ formato: 1, datos: { diagram: { name: 'Torre', ...extra }, buildings: {}, containers: {}, devices, connections: {} } });
const eq = (id: string, serie: string, x = 0) => ({ id, modelId: 'm1', serialNumber: serie, x, y: 0, photos: [], config: [], status: 'operativo' });

describe('fusionarNodos', () => {
  it('aplica lo de la propuesta sobre una versión que cambió otras piezas', () => {
    const base = nodo({ a: eq('a', 'S1'), b: eq('b', 'S2') });
    const propuesta = nodo({ a: eq('a', 'S1-nuevo'), b: eq('b', 'S2'), c: eq('c', 'S3') });
    const actual = nodo({ a: eq('a', 'S1'), b: eq('b', 'S2', 50) }, { address: 'Cerro 1' });
    const { nodo: r, conflictos } = fusionarNodos(base, propuesta, actual);
    const d = (r.datos as { devices: Record<string, { serialNumber: string; x: number }>; diagram: Record<string, unknown> });
    expect(conflictos).toEqual([]);
    expect(d.devices.a.serialNumber).toBe('S1-nuevo');
    expect(d.devices.b.x).toBe(50);
    expect(d.devices.c).toBeDefined();
    expect(d.diagram.address).toBe('Cerro 1');
  });

  it('quitar en la propuesta quita; si la otra versión lo cambió, es conflicto', () => {
    const base = nodo({ a: eq('a', 'S1'), b: eq('b', 'S2') });
    const propuesta = nodo({});
    const actual = nodo({ a: eq('a', 'S1'), b: eq('b', 'S2-otra') });
    const { nodo: r, conflictos } = fusionarNodos(base, propuesta, actual);
    const devices = (r.datos as { devices: Record<string, unknown> }).devices;
    expect(devices.a).toBeUndefined();
    expect(devices.b).toBeDefined();
    expect(conflictos).toHaveLength(1);
    expect(conflictos[0]).toMatch(/^equipo /);
  });

  it('el mismo cambio en las dos no es conflicto', () => {
    const base = nodo({ a: eq('a', 'S1') });
    const igual = nodo({ a: eq('a', 'S9') });
    expect(fusionarNodos(base, igual, igual).conflictos).toEqual([]);
  });

  it('sin cambios posteriores, el resultado es la propuesta', () => {
    const base = nodo({ a: eq('a', 'S1') });
    const propuesta = nodo({ a: eq('a', 'S2'), b: eq('b', 'S3') }, { name: 'Torre Norte' });
    const r = fusionarNodos(base, propuesta, base).nodo as { datos: unknown };
    expect(r.datos).toEqual(propuesta.datos);
  });
});
