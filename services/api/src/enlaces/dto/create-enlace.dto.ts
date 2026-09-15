import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString } from 'class-validator';
import { EstadoEnlace, TipoMedio } from '@compuzells/db';

export class CreateEnlaceDto {
  @IsString()
  nodoOrigenId: string;

  @IsString()
  nodoDestinoId: string;

  @IsOptional()
  @IsString()
  equipoEmisor?: string;

  @IsOptional()
  @IsString()
  equipoReceptor?: string;

  @IsEnum(TipoMedio)
  tipoMedio: TipoMedio;

  @IsOptional()
  @IsEnum(EstadoEnlace)
  estadoEnlace?: EstadoEnlace;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  distanciaKm?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  gananciaTxDb?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  gananciaRxDb?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  perdidaDb?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  frecuenciaGhz?: number;
}