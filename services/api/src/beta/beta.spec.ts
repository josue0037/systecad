import { claveValida } from './clave-beta.guard';
import { inicioDelDia } from './beta.service';

describe('beta del servidor', () => {
  const clave = 'x'.repeat(40);

  it('solo acepta la clave exacta de 32+ caracteres', () => {
    expect(claveValida(clave, clave)).toBe(true);
    expect(claveValida(`${clave}y`, clave)).toBe(false);
    expect(claveValida(undefined, clave)).toBe(false);
    expect(claveValida('corta', 'corta')).toBe(false);
    expect(claveValida(clave, undefined)).toBe(false);
  });

  it('cuenta el día en hora de Ciudad de México', () => {
    // 3 de enero 05:59 UTC = 2 de enero 23:59 en CDMX
    expect(inicioDelDia(new Date('2027-01-03T05:59:00Z')).toISOString()).toBe(
      '2027-01-02T06:00:00.000Z',
    );
    expect(inicioDelDia(new Date('2027-01-03T06:00:00Z')).toISOString()).toBe(
      '2027-01-03T06:00:00.000Z',
    );
  });
});
