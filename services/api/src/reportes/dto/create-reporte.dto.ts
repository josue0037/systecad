import { IsDateString, IsEnum, IsOptional, IsString, Matches } from 'class-validator';
import { EstadoReporte, TipoReporte } from '@compuzells/db';

export class CreateReporteDto {
  @IsOptional()
  @IsString()
  nodoId?: string;

  @IsOptional()
  @IsString()
  enlaceId?: string;

  @IsEnum(TipoReporte)
  tipoReporte: TipoReporte;

  @IsString()
  asunto: string;

  @IsOptional()
  @IsString()
  clasificacionDispositivo?: string;

  @IsOptional()
  @IsString()
  observaciones?: string;

  @IsOptional()
  @IsString()
  tecnicoId?: string;

  @IsOptional()
  @IsString()
  creadoPorId?: string;

  @IsOptional()
  @IsDateString()
  fechaAtencion?: string;

  /** HH:MM o HH:MM:SS para la columna @db.Time */
  @IsOptional()
  @IsString()
  @Matches(/^([01]\d|2[0-3]):[0-5]\d(:[0-5]\d)?$/, {
    message: 'horaAtencion debe tener formato HH:MM o HH:MM:SS',
  })
  horaAtencion?: string;

  @IsOptional()
  @IsEnum(EstadoReporte)
  estadoReporte?: EstadoReporte;
}