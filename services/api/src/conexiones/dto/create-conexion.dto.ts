import { IsEnum, IsOptional, IsString } from 'class-validator';
import { ProtocoloConexion, TipoCable } from '@compuzells/db';

export class CreateConexionDto {
  @IsString()
  instanciaOrigenId: string;

  @IsString()
  puertoOrigen: string;

  @IsString()
  instanciaDestinoId: string;

  @IsString()
  puertoDestino: string;

  @IsOptional()
  @IsEnum(ProtocoloConexion)
  protocolo?: ProtocoloConexion;

  @IsOptional()
  @IsEnum(TipoCable)
  tipoCable?: TipoCable;

  @IsOptional()
  @IsString()
  colorCable?: string;

  @IsOptional()
  @IsString()
  etiqueta?: string;
}