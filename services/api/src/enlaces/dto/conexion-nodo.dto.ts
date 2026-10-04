import { PickType } from '@nestjs/mapped-types';
import { EstadoEnlace } from '@compuzells/db';
import { IsEnum, IsIn, IsNotEmpty, IsOptional, IsString, IsUUID } from 'class-validator';
import { CreateEnlaceDto } from './create-enlace.dto';

export class CrearConexionNodoDto extends PickType(CreateEnlaceDto, [
  'tipoMedio', 'frecuenciaGhz', 'distanciaKm', 'gananciaTxDb', 'gananciaRxDb', 'perdidaDb',
] as const) {
  @IsUUID()
  perspectivaNodoId: string;

  @IsUUID()
  nodoRemotoId: string;

  @IsString()
  @IsNotEmpty()
  instanciaPropiaId: string;

  @IsString()
  @IsNotEmpty()
  instanciaRemotaId: string;

  @IsIn(['EMITE', 'RECIBE'])
  sentido: 'EMITE' | 'RECIBE';

  @IsOptional()
  @IsEnum(EstadoEnlace)
  estadoLeg?: EstadoEnlace;

  // Al editar se conserva la identidad, incluso si cambia la pareja física.
  @IsOptional()
  @IsUUID()
  enlaceId?: string;
}
