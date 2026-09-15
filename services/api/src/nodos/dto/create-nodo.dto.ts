import { Type } from 'class-transformer';
import {
  IsEnum,
  IsLatitude,
  IsLongitude,
  IsNumber,
  IsOptional,
  IsString,
  Max,
  Min,
} from 'class-validator';
import { EstadoOperativo } from '@compuzells/db';

export class CreateNodoDto {
  @IsString()
  nombreNodo: string;

  @IsLatitude({ message: 'latitud inválida (debe ser -90..90)' })
  latitud: number;

  @IsLongitude({ message: 'longitud inválida (debe ser -180..180)' })
  longitud: number;

  @IsOptional()
  @IsString()
  direccionFisica?: string;

  @IsOptional()
  @IsString()
  direccionIp?: string;

  @IsOptional()
  @IsString()
  macAddress?: string;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  potenciaDbm?: number;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 2 })
  frecuenciaGhz?: number;

  @IsOptional()
  @IsEnum(EstadoOperativo)
  estadoOperativo?: EstadoOperativo;

  @IsOptional()
  @Type(() => Number)
  @IsNumber({ maxDecimalPlaces: 1 })
  alturaM?: number;

  @IsOptional()
  @IsString()
  accesoFisico?: string;

  @IsOptional()
  @IsString()
  responsable?: string;
}