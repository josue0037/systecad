import { IsEmail, IsEnum, IsOptional, IsString, MinLength } from 'class-validator';
import { EstadoUsuario } from '@compuzells/db';

export class CreateUsuarioDto {
  @IsString()
  nombre: string;

  @IsEmail({}, { message: 'email inválido' })
  email: string;

  /** Se hashea a passwordHash en el servicio; nunca se devuelve. */
  @IsString()
  @MinLength(6, { message: 'La contraseña debe tener al menos 6 caracteres' })
  password: string;

  @IsString()
  rolId: string;

  @IsOptional()
  @IsEnum(EstadoUsuario)
  estado?: EstadoUsuario;
}