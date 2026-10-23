import { buscarModelos } from './buscar-modelos';

const modelos = [
  { id: 'pl100d12v2', name: 'PL100D12V2 Batería AGM-VRLA Ciclo Profundo / 12 Vcc / 100 Ah', brand: 'Epcom', model: 'PL100D12V2', extra: 'Energía' },
  { id: 'rocket-5ac-lite', name: 'Radio base airMAX AC 5 GHz', brand: 'Ubiquiti', model: 'Rocket 5AC Lite', extra: 'Radios' },
  { id: 'am5g19120', name: 'Antena sectorial airMAX 5 GHz de 19 dBi para Rocket', brand: 'Ubiquiti', model: 'AM-5G19-120', extra: 'Antenas' },
];

describe('buscarModelos', () => {
  it('sin texto devuelve todo en el mismo orden', () => {
    expect(buscarModelos(modelos, '  ')).toEqual(modelos);
  });

  it('ignora acentos y mayúsculas', () => {
    expect(buscarModelos(modelos, 'BATERIA').map(m => m.id)).toEqual(['pl100d12v2']);
    expect(buscarModelos(modelos, 'energía').map(m => m.id)).toEqual(['pl100d12v2']);
  });

  it('todas las palabras deben coincidir', () => {
    expect(buscarModelos(modelos, 'ubiquiti 5ac').map(m => m.id)).toEqual(['rocket-5ac-lite']);
    expect(buscarModelos(modelos, 'ubiquiti bateria')).toEqual([]);
  });

  it('primero lo que coincide en marca o modelo', () => {
    // la antena dice "Rocket" solo en la descripción; el radio lo trae en el modelo
    expect(buscarModelos(modelos, 'rocket').map(m => m.id)).toEqual(['rocket-5ac-lite', 'am5g19120']);
  });

  it('busca por la clave de la ficha', () => {
    expect(buscarModelos(modelos, 'am5g19').map(m => m.id)).toEqual(['am5g19120']);
  });
});
