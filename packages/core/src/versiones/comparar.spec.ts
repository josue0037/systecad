import { compararNodos, datosDeNodo, resumirCambios } from './comparar';

const marca = (estado: string, extra: Record<string, unknown> = {}) => ({ estado, fecha: '2026-12-01T10:00:00Z', autor: 'Ana', ...extra });

/** Un nodo pequeño: un rack con router y switch, un cable UTP y una batería con eliminador. */
function base() {
  return {
    formato: 1,
    datos: {
      diagram: { id: 'diagrama', name: 'Torre Totolmajac', operativeStatus: 'operativo' },
      buildings: { b1: { id: 'b1', name: 'Caseta', x: 0, y: 0 } },
      containers: { c1: { id: 'c1', name: 'Rack 1', typeId: 'rack', buildingId: 'b1', photos: [], x: 10, y: 10 } },
      devices: {
        r1: { id: 'r1', modelId: 'router', containerId: 'c1', montaje: { u: 10 }, status: 'operativo', config: [{ key: 'IP', value: '10.0.0.1' }], photos: [], x: 1, y: 1 },
        s1: { id: 's1', modelId: 'switch-viejo', containerId: 'c1', montaje: { u: 12 }, status: 'operativo', config: [], photos: [], x: 2, y: 2 },
      },
      connections: {
        k1: { id: 'k1', cableTypeId: 'utp', sourceDeviceId: 'r1', sourcePort: 'eth1', targetDeviceId: 's1', targetPort: 'eth2', color: '#2563eb', creadoEn: 1 },
      },
    },
  };
}
type Nodo = ReturnType<typeof base>;
const copia = (n: Nodo): Nodo => JSON.parse(JSON.stringify(n));
const nombres = {
  modelo: (id: string) => ({ router: 'Router RB4011', 'switch-viejo': 'Switch TP-Link', 'switch-nuevo': 'Switch CRS326' } as Record<string, string>)[id],
  tipoCable: (id: string) => ({ utp: 'UTP' } as Record<string, string>)[id],
};

describe('compararNodos', () => {
  it('la misma versión no tiene cambios, aunque se muevan piezas en el lienzo o cambie el formato de entrada', () => {
    const b = copia(base());
    b.datos.devices.r1.x = 500;
    b.datos.containers.c1.y = 300;
    expect(compararNodos(base(), b).cambios).toEqual([]);
    expect(compararNodos(JSON.stringify(base()), base().datos).cambios).toEqual([]);
  });

  it('un equipo quitado y otro puesto en el mismo lugar es un reemplazo', () => {
    const b = copia(base());
    delete (b.datos.devices as Record<string, unknown>).s1;
    (b.datos.devices as Record<string, unknown>).s2 = { id: 's2', modelId: 'switch-nuevo', containerId: 'c1', montaje: { u: 12 }, status: 'operativo', config: [], photos: [], x: 2, y: 2 };
    b.datos.connections.k1.targetDeviceId = 's2';
    const { cambios, marcas } = compararNodos(base(), b, nombres);
    expect(cambios.map(c => c.texto)).toEqual([
      'Se cambió Switch TP-Link por Switch CRS326 en Rack 1, U12',
      'UTP de Router RB4011 eth1 ahora va a Switch CRS326 eth2 (antes de Router RB4011 eth1 a Switch TP-Link eth2)',
    ]);
    expect(marcas.equipo).toEqual({ s1: 'quitado', s2: 'agregado' });
    expect(marcas.cable).toEqual({ k1: 'cambiado' });
  });

  it('equipos agregados, quitados y movidos de contenedor o de U', () => {
    const b = copia(base());
    (b.datos.containers as Record<string, unknown>).c2 = { id: 'c2', name: 'Gabinete A', typeId: 'gabinete', photos: [], x: 0, y: 0 };
    (b.datos.devices.r1 as Record<string, unknown>).containerId = 'c2';
    delete (b.datos.devices.r1 as Record<string, unknown>).montaje;
    b.datos.devices.s1.montaje = { u: 14 };
    (b.datos.devices as Record<string, unknown>).bat = { id: 'bat', modelId: 'bateria', containerId: 'c1', status: 'operativo', config: [], photos: [], x: 0, y: 0 };
    const textos = compararNodos(base(), b, nombres).cambios.map(c => c.texto);
    expect(textos).toEqual([
      'Se agregó Gabinete A',
      'Se agregó bateria en Rack 1',
      'Router RB4011 pasó de Rack 1, U10 a Gabinete A',
      'Switch TP-Link pasó de Rack 1, U12 a Rack 1, U14',
    ]);
  });

  it('configuración, número de serie, estado del equipo y puertos marcados', () => {
    const b = copia(base());
    const r1 = b.datos.devices.r1 as Record<string, unknown>;
    r1.config = [{ key: 'IP', value: '10.0.0.254' }, { key: 'Gateway', value: '10.0.0.1' }];
    r1.serialNumber = 'HEX123';
    r1.status = 'falla';
    r1.estadoCambio = { motivo: 'no enciende', fecha: '2026-12-02' };
    r1.puertosEstado = { eth3: marca('no-funciona', { motivo: 'sin enlace', medicion: { valor: 2.1, unidad: 'V' } }) };
    const textos = compararNodos(base(), b, nombres).cambios.map(c => c.texto);
    expect(textos).toEqual([
      'Router RB4011 (Rack 1): Número de serie (vacío) → «HEX123»',
      'Router RB4011 (Rack 1): estado Operativo → Falla (no enciende)',
      'Router RB4011 (Rack 1): IP «10.0.0.1» → «10.0.0.254»',
      'Router RB4011 (Rack 1): Gateway (vacío) → «10.0.0.1»',
      'Router RB4011 (Rack 1): puerto eth3 No funciona: sin enlace, 2.1 V',
    ]);
  });

  it('un puerto que se repara aparece como desmarcado; la misma marca con otra fecha no es cambio', () => {
    const a = copia(base());
    (a.datos.devices.r1 as Record<string, unknown>).puertosEstado = { eth3: marca('no-funciona'), eth4: marca('deshabilitado') };
    const b = copia(a);
    (b.datos.devices.r1 as Record<string, unknown>).puertosEstado = { eth4: { ...marca('deshabilitado'), fecha: '2026-12-05T00:00:00Z' } };
    const { cambios } = compararNodos(a, b, nombres);
    expect(cambios.map(c => [c.tipo, c.texto])).toEqual([['desmarcado', 'Router RB4011 (Rack 1): puerto eth3 ya funciona (antes No funciona)']]);
  });

  it('cables: color a mano, etiqueta, estado, agregados y quitados', () => {
    const b = copia(base());
    Object.assign(b.datos.connections.k1, { color: '#dc2626', colorManual: true, physicalLabel: 'P-07', estado: marca('no-funciona', { motivo: 'cable pelado' }) });
    (b.datos.connections as Record<string, unknown>).k2 = { id: 'k2', cableTypeId: 'utp', sourceDeviceId: 'r1', sourcePort: 'eth2', targetDeviceId: 's1', targetPort: 'eth3' };
    const { cambios } = compararNodos(base(), b, nombres);
    expect(cambios.map(c => c.texto)).toEqual([
      'UTP de Router RB4011 eth1 a Switch TP-Link eth2: Etiqueta (vacío) → «P-07»',
      'UTP de Router RB4011 eth1 a Switch TP-Link eth2: Color «el de su tipo» → «#dc2626»',
      'Cable UTP de Router RB4011 eth1 a Switch TP-Link eth2: No funciona: cable pelado',
      'Se agregó el cable UTP de Router RB4011 eth2 a Switch TP-Link eth3',
    ]);
  });

  it('el color automático de un cable no cuenta como cambio', () => {
    const b = copia(base());
    b.datos.connections.k1.color = '#000000';
    expect(compararNodos(base(), b).cambios).toEqual([]);
  });

  it('contenedor renombrado, edificio quitado y nombre del nodo', () => {
    const b = copia(base());
    b.datos.containers.c1.name = 'Rack principal';
    delete (b.datos.containers.c1 as Record<string, unknown>).buildingId;
    b.datos.buildings = {} as typeof b.datos.buildings;
    b.datos.diagram.name = 'Torre Totolmajac Norte';
    const { cambios } = compararNodos(base(), b, nombres);
    expect(cambios.map(c => c.texto)).toEqual([
      'Nodo: Nombre «Torre Totolmajac» → «Torre Totolmajac Norte»',
      'Se quitó el edificio Caseta',
      'Rack principal pasó de Caseta a fuera de edificio',
      'Rack principal: Nombre «Rack 1» → «Rack principal»',
    ]);
  });

  it('sin catálogo usa los ids, y una entrada rota cuenta como nodo vacío', () => {
    const b = copia(base());
    b.datos.devices.s1.modelId = 'switch-nuevo';
    expect(compararNodos(base(), b).cambios[0].texto).toBe('Se cambió switch-viejo por switch-nuevo en Rack 1, U12');
    expect(datosDeNodo('no es json').devices).toEqual({});
    // nombre del nodo, edificio, contenedor, 2 equipos y 1 cable
    expect(compararNodos('{', base()).cambios.length).toBe(6);
  });
});

describe('resumirCambios', () => {
  it('cuenta piezas distintas, no líneas', () => {
    const b = copia(base());
    (b.datos.devices.r1 as Record<string, unknown>).serialNumber = 'X';
    (b.datos.devices.r1 as Record<string, unknown>).notes = 'Y';
    b.datos.connections.k1.cableTypeId = 'fibra';
    expect(resumirCambios(compararNodos(base(), b).cambios)).toBe('Cambiaron 1 equipo y 1 cable');
    expect(resumirCambios([])).toBe('Sin cambios');
  });
});
