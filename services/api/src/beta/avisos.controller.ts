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
  ArrayMaxSize,
  IsArray,
  IsIn,
  IsInt,
  IsOptional,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Public } from '../auth/decorators/public.decorator';
import {
  AvisosService,
  MAXIMO_FOTOS,
  MAXIMO_FOTO_BYTES,
  MOTIVOS,
  OBJETIVOS,
  TIPOS_AVISO,
  type NuevoAviso,
} from './avisos.service';
import { ClaveBetaGuard } from './clave-beta.guard';
import { Tecnico, type TecnicoBeta } from './tecnico.decorator';

class AvisoDto implements NuevoAviso {
  @IsInt() @Min(1) version!: number;
  @IsIn(TIPOS_AVISO) tipo!: NuevoAviso['tipo'];
  @IsOptional() @IsIn(MOTIVOS) motivo?: NuevoAviso['motivo'];
  @IsOptional() @IsIn(OBJETIVOS) objetivoTipo?: NuevoAviso['objetivoTipo'];
  @IsOptional() @IsString() @MaxLength(80) objetivoId?: string;
  @IsOptional() @IsString() @MaxLength(160) objetivoNombre?: string;
  @IsString() @MinLength(3) @MaxLength(2000) texto!: string;
  @IsArray()
  @ArrayMaxSize(MAXIMO_FOTOS)
  @IsString({ each: true })
  @MaxLength(Math.ceil((MAXIMO_FOTO_BYTES * 4) / 3) + 40, { each: true })
  fotos!: string[];
}

/** Reportes y observaciones de un nodo compartido, y sus fotos. */
@Public()
@SkipThrottle()
@UseGuards(ClaveBetaGuard)
@Controller('beta')
export class AvisosController {
  constructor(private readonly avisos: AvisosService) {}

  @Get('nodos/:id/avisos')
  listar(@Tecnico() t: TecnicoBeta, @Param('id') id: string) {
    return this.avisos.listar(t, id);
  }

  @Post('nodos/:id/avisos')
  @HttpCode(200)
  crear(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Body() d: AvisoDto,
  ) {
    return this.avisos.crear(t, id, d);
  }

  @Post('nodos/:id/avisos/:aviso/descartar')
  @HttpCode(200)
  descartar(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Param('aviso') aviso: string,
  ) {
    return this.avisos.descartar(t, id, aviso);
  }

  @Get('fotos/:id')
  foto(@Tecnico() t: TecnicoBeta, @Param('id') id: string) {
    return this.avisos.foto(t, id);
  }
}
