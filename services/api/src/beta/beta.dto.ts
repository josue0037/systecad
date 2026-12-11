import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  MinLength,
} from 'class-validator';

// La función de Cloudflare ya limpió y acotó cada campo (functions/_lib/entrada.ts);
// aquí se vuelven a cerrar tipos y largos por si alguien llega con la clave por otro lado.

class Tecnico {
  @IsEmail() @MaxLength(254) correo!: string;
  @IsString() @MinLength(1) @MaxLength(120) nombre!: string;
}

export class FeedbackBetaDto extends Tecnico {
  @IsIn(['error', 'sugerencia', 'falta-equipo', 'ficha-incorrecta'])
  tipo!: string;
  @IsString() @MinLength(1) @MaxLength(2000) texto!: string;
  @IsOptional() @IsString() @MaxLength(120) ficha?: string;
  @IsOptional() @IsString() @MaxLength(40) pantalla?: string;
  @IsOptional() @IsString() @MaxLength(300) dispositivo?: string;
  @IsString() @MaxLength(40) version!: string;
  @IsOptional() @IsString() @MaxLength(40000) topologia?: string;
}

export class ValidacionBetaDto extends Tecnico {
  @IsString() @MinLength(1) @MaxLength(120) ficha!: string;
  @IsIn(['VALIDAR', 'RECHAZAR']) decision!: 'VALIDAR' | 'RECHAZAR';
  @IsOptional() @IsString() @MaxLength(1000) motivo?: string;
  @IsString() @MaxLength(40) version!: string;
}

export class MarcarDto {
  @IsArray() @IsInt({ each: true }) filas!: number[];
  @IsString() @MaxLength(300) pr!: string;
}
