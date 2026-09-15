import { IsEnum, IsOptional, IsString } from 'class-validator';
import { TipoDocumento } from '@compuzells/db';

export class CreateDocumentoDto {
  @IsOptional()
  @IsString()
  nodoId?: string;

  @IsOptional()
  @IsString()
  subidoPorId?: string;

  @IsString()
  nombreArchivo: string;

  @IsEnum(TipoDocumento)
  tipoDocumento: TipoDocumento;

  @IsString()
  urlArchivo: string;
}