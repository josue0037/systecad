import { Type } from 'class-transformer';
import {
  IsDateString,
  IsEnum,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
} from 'class-validator';
import { EstadoInstancia, Prisma } from '@compuzells/db';

export class CreateInstanciaDto {
  @IsString()
  nodoId: string;

  @IsString()
  catalogoId: string;

  @IsOptional()
  @IsString()
  numeroSerie?: string;

  @IsOptional()
  @IsString()
  ubicacionSitio?: string;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  posicionX?: number;

  @IsOptional()
  @Type(() => Number)
  @IsInt()
  posicionY?: number;

  @IsOptional()
  @IsString()
  ipGestion?: string;

  @IsOptional()
  @IsDateString()
  fechaInstalacion?: string;

  @IsOptional()
  @IsEnum(EstadoInstancia)
  estadoInstancia?: EstadoInstancia;

  /** JSONB configuración real del equipo instalado (IP, VLAN, SSID...) */
  @IsOptional()
  @IsObject()
  configuracion?: Prisma.InputJsonValue;

  @IsOptional()
  @IsString()
  notas?: string;
}