import { Type } from 'class-transformer';
import { IsEnum, IsNumber, IsOptional, IsString, IsUUID } from 'class-validator';
import { EstadoEnlace, TipoMedio } from '@compuzells/db';

export class CreateEnlaceDto {
  @IsUUID()
  nodoOrigenId: string;

  @IsUUID()
  nodoDestinoId: string;

  // Instancia del nodo ORIGEN que radia hacia el destino
  @IsOptional()
  @IsString()
  instanciaEmisoraId?: string;

  // Instancia del nodo DESTINO que radia hacia el origen
  @IsOptional()
  @IsString()
  instanciaReceptoraId?: string;

  // Campos legacy (texto libre); la API los sobreescribe con la instancia referenciada
  @IsOptional()
  @IsString()
  equipoEmisor?: string;

  @IsOptional()
  @IsString()
  equipoReceptor?: string;

  @IsEnum(TipoMedio)
  tipoMedio: TipoMedio;

  // Estado por leg (sentido origen→destino / destino→origen). La API no confía en
  // stateEnlace del input: lo recalcula siempre desde los legs.
  @IsOptional()
  @IsEnum(EstadoEnlace)
  estadoLegTx?: EstadoEnlace;

  @IsOptional()
  @IsEnum(EstadoEnlace)
  estadoLegRx?: EstadoEnlace;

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
