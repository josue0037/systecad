import { esquemaNodo } from './esquema';

const nodo = {
  formato: 1,
  datos: {
    diagram: { id: 'diagrama', name: 'Torre' },
    buildings: { b1: { id: 'b1', name: 'Caseta', x: 0, y: 0 } },
    containers: {
      c1: { id: 'c1', name: 'Rack 1', buildingId: 'b1', x: 10, y: 10 },
      c2: { id: 'c2', name: 'Gabinete suelto', x: 900, y: 0 },
    },
    devices: {
      r1: { id: 'r1', modelId: 'router', containerId: 'c1', status: 'operativo', serialNumber: 'AB12', x: 1, y: 1 },
      s1: { id: 's1', modelId: 'switch', containerId: 'c1', status: 'falla', x: 2, y: 2 },
      h1: { id: 'h1', modelId: 'huerfano', containerId: 'no-existe', status: 'operativo', x: 0, y: 500 },
    },
    connections: {
      k1: { id: 'k1', cableTypeId: 'utp', sourceDeviceId: 'r1', sourcePort: 'eth1', targetDeviceId: 's1', targetPort: 'eth2' },
      k2: { id: 'k2', cableTypeId: 'utp', sourceDeviceId: 's1', targetDeviceId: 'r1' },
      k3: { id: 'k3', cableTypeId: 'utp', sourceDeviceId: 'r1', targetDeviceId: 'quitado' },
    },
  },
};

const dentro = (a: { x: number; y: number; w: number; h: number }, b: { x: number; y: number; w: number; h: number }) =>
  a.x >= b.x && a.y >= b.y && a.x + a.w <= b.x + b.w && a.y + a.h <= b.y + b.h;

describe('esquemaNodo', () => {
  const e = esquemaNodo(nodo, { modelo: id => (id === 'router' ? 'Router RB4011' : undefined), tipoCable: () => 'UTP' });
  const caja = (id: string) => e.cajas.find(c => c.id === id)!;

  it('anida equipos en su contenedor y contenedores en su edificio', () => {
    expect(dentro(caja('r1'), caja('c1'))).toBe(true);
    expect(dentro(caja('s1'), caja('c1'))).toBe(true);
    expect(dentro(caja('c1'), caja('b1'))).toBe(true);
    expect(dentro(caja('c2'), caja('b1'))).toBe(false);
    // un equipo cuyo contenedor no existe queda suelto, no se pierde
    expect(caja('h1')).toBeDefined();
    expect(dentro(caja('h1'), caja('b1'))).toBe(false);
  });

  it('nombra equipos con el catálogo y muestra serie o estado', () => {
    expect(caja('r1')).toMatchObject({ titulo: 'Router RB4011', detalle: 'S/N AB12' });
    expect(caja('s1')).toMatchObject({ titulo: 'switch', detalle: 'Falla' });
  });

  it('dibuja cables entre equipos existentes y abre en abanico los paralelos', () => {
    expect(e.cables.map(c => c.id)).toEqual(['k1', 'k2']);
    expect(e.cables[0].titulo).toBe('UTP: eth1 → eth2');
    expect(e.cables[0].curva).toBe(-e.cables[1].curva);
    expect(e.cables[0].curva).not.toBe(0);
  });

  it('las cajas de equipos no se enciman y todo cabe en el tamaño', () => {
    const equipos = e.cajas.filter(c => c.pieza === 'equipo');
    for (const a of equipos) for (const b of equipos) {
      if (a === b) continue;
      expect(a.x + a.w <= b.x || b.x + b.w <= a.x || a.y + a.h <= b.y || b.y + b.h <= a.y).toBe(true);
    }
    for (const c of e.cajas) expect(c.x + c.w <= e.ancho && c.y + c.h <= e.alto).toBe(true);
  });

  it('acepta un nodo vacío o roto', () => {
    expect(esquemaNodo('no es json').cajas).toEqual([]);
    expect(esquemaNodo({}).ancho).toBeGreaterThan(0);
  });
});

describe('esquemaNodo con ancho', () => {
  it('un ancho menor apila los bloques en vez de ponerlos en una fila', () => {
    const ancho = esquemaNodo(nodo);
    const angosto = esquemaNodo(nodo, {}, { ancho: 500 });
    expect(angosto.ancho).toBeLessThan(ancho.ancho);
    expect(angosto.alto).toBeGreaterThan(ancho.alto);
  });
});
