import { IsEnum, IsObject, IsOptional, IsString } from 'class-validator';
import {
  ClasificacionDispositivo,
  Prisma,
  TipoDispositivo,
} from '@compuzells/db';

export class CreateCatalogoDto {
  @IsString()
  nombreModelo: string;

  @IsOptional()
  @IsString()
  marca?: string;

  @IsOptional()
  @IsString()
  modelo?: string;

  @IsEnum(TipoDispositivo)
  tipoDispositivo: TipoDispositivo;

  @IsEnum(ClasificacionDispositivo)
  clasificacion: ClasificacionDispositivo;

  /** JSONB libre según tipo (puertos, ganancia, VA...) */
  @IsOptional()
  @IsObject()
  caracteristicas?: Prisma.InputJsonValue;

  @IsOptional()
  @IsString()
  descripcion?: string;

  /** JSONB array de URLs de fotos */
  @IsOptional()
  @IsObject()
  imagenes?: Prisma.InputJsonValue;

  @IsOptional()
  @IsString()
  alimentacionElectrica?: string;

  @IsOptional()
  @IsString()
  urlManualPdf?: string;
}