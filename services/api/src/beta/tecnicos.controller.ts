import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import {
  IsEmail,
  IsInt,
  IsObject,
  IsOptional,
  IsString,
  Matches,
  MaxLength,
  Min,
} from 'class-validator';
import { Public } from '../auth/decorators/public.decorator';
import { ClaveBetaGuard } from './clave-beta.guard';
import { MAXIMO_FOTO_PRACTICA, PracticaService } from './practica.service';
import { Tecnico, type TecnicoBeta } from './tecnico.decorator';
import { TecnicosService } from './tecnicos.service';

class EstadoDto {
  @IsEmail() @MaxLength(254) correo!: string;
  @IsOptional() @Matches(/^\d{4}-\d{2}-\d{2}$/) acepto?: string;
}

class GuardarPracticaDto {
  @IsInt() @Min(0) revision!: number;
  @IsObject() topologia!: Record<string, unknown>;
}

class FotoPracticaDto {
  // data:image/…;base64, de hasta 750 KB
  @IsString()
  @MaxLength(Math.ceil((MAXIMO_FOTO_PRACTICA * 4) / 3) + 40)
  data!: string;
}

/**
 * Lo que la beta todavía leía de la hoja de Google: la lista de técnicos y el
 * lienzo común de Práctica. Mismo candado que el resto de /api/beta.
 */
@Public()
@SkipThrottle()
@UseGuards(ClaveBetaGuard)
@Controller('beta')
export class TecnicosController {
  constructor(
    private readonly tecnicos: TecnicosService,
    private readonly practica: PracticaService,
  ) {}

  /** Quién es el correo de la sesión: si está registrado, su nombre, si valida y qué términos aceptó. */
  @Post('tecnicos/estado')
  @HttpCode(200)
  estado(@Body() d: EstadoDto) {
    return this.tecnicos.estado(d.correo, d.acepto);
  }

  @Get('practica')
  leer() {
    return this.practica.leer();
  }

  @Post('practica')
  @HttpCode(200)
  guardar(@Tecnico() t: TecnicoBeta, @Body() d: GuardarPracticaDto) {
    return this.practica.guardar(t, d.revision, d.topologia);
  }

  @Post('practica/fotos')
  @HttpCode(200)
  subirFoto(@Tecnico() t: TecnicoBeta, @Body() d: FotoPracticaDto) {
    return this.practica.subirFoto(t, d.data);
  }

  @Get('practica/fotos/:id')
  foto(@Param('id') id: string) {
    return this.practica.foto(id);
  }
}
