import { plainToInstance } from 'class-transformer';
import { validate } from 'class-validator';
import { CrearConexionNodoDto } from './conexion-nodo.dto';
const valid = {
  perspectivaNodoId: '8b14b570-a354-4111-813b-fd34f1e5fc40',
  nodoRemotoId: '8b14b570-a354-4111-813b-fd34f1e5fc41',
  instanciaPropiaId: 'diagram:device', instanciaRemotaId: 'other:device',
  sentido: 'EMITE', tipoMedio: 'RADIOENLACE_RF',
};
const errors = (input: object) => validate(plainToInstance(CrearConexionNodoDto, input), { whitelist: true, forbidNonWhitelisted: true });
describe('DTO de conexión', () => {
  it('acepta IDs de instancia no UUID y transforma métricas', async () => {
    const dto = plainToInstance(CrearConexionNodoDto, { ...valid, frecuenciaGhz: '5.8' });
    expect(await errors(dto)).toHaveLength(0);
    expect(dto.frecuenciaGhz).toBe(5.8);
  });
  it.each([
    { perspectivaNodoId: 'bad' }, { nodoRemotoId: null }, { instanciaPropiaId: '' },
    { instanciaRemotaId: null }, { sentido: 'OTRO' }, { tipoMedio: 'OTRO' },
    { estadoLeg: 'OTRO' }, { frecuenciaGhz: 'bad' }, { frecuenciaGhz: 1.234 },
    { enlaceId: 'bad' }, { estadoEnlace: 'ACTIVO' },
  ])('rechaza campo inválido o agregado por cliente: %j', async patch => {
    expect((await errors({ ...valid, ...patch })).length).toBeGreaterThan(0);
  });
});

