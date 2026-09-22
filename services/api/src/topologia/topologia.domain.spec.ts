import {
  calcularEstadoDiagrama,
  validarPadresDispositivo,
  validarConexion,
} from './topologia.domain';

describe('dominio de topología', () => {
  it('eleva el diagrama a FALLA si cualquier dispositivo falla', () => {
    expect(calcularEstadoDiagrama(['OPERATIVO', 'FALLA'], 'MANTENIMIENTO')).toBe('FALLA');
  });

  it('respeta el mantenimiento manual cuando no existen fallas', () => {
    expect(calcularEstadoDiagrama(['OPERATIVO'], 'MANTENIMIENTO')).toBe('MANTENIMIENTO');
  });

  it('deriva mantenimiento de los dispositivos sin override', () => {
    expect(calcularEstadoDiagrama(['OPERATIVO', 'MANTENIMIENTO'])).toBe('MANTENIMIENTO');
  });

  it('mantiene operativo cuando no hay fallas ni mantenimiento', () => {
    expect(calcularEstadoDiagrama(['OPERATIVO', 'RETIRADO'])).toBe('OPERATIVO');
  });

  it('impide asignar simultáneamente edificio y contenedor', () => {
    expect(() =>
      validarPadresDispositivo({ edificioId: 'edificio', contenedorId: 'contenedor' }),
    ).toThrow('un solo padre');
  });

  it('acepta un dispositivo suelto o con un único padre', () => {
    expect(() => validarPadresDispositivo({ edificioId: 'edificio' })).not.toThrow();
    expect(() => validarPadresDispositivo({})).not.toThrow();
  });

  it('impide conectar un puerto consigo mismo', () => {
    expect(() => validarConexion('puerto-1', 'puerto-1')).toThrow('distintos');
  });

  it('acepta una conexión entre extremos distintos', () => {
    expect(() => validarConexion('origen', 'destino')).not.toThrow();
  });
});
