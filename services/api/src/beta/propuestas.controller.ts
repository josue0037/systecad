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
  IsInt,
  IsString,
  MaxLength,
  Min,
  MinLength,
} from 'class-validator';
import { Public } from '../auth/decorators/public.decorator';
import { MAXIMO_FOTOS, MAXIMO_FOTO_BYTES } from './avisos.service';
import { ClaveBetaGuard } from './clave-beta.guard';
import { MAXIMO_NODO } from './nodos.service';
import { PropuestasService, type NuevaPropuesta } from './propuestas.service';
import { Tecnico, type TecnicoBeta } from './tecnico.decorator';

class PropuestaDto implements NuevaPropuesta {
  @IsInt() @Min(1) base!: number;
  @IsString() @MaxLength(MAXIMO_NODO) datos!: string;
  @IsString() @MinLength(3) @MaxLength(2000) texto!: string;
  @IsArray()
  @ArrayMaxSize(MAXIMO_FOTOS)
  @IsString({ each: true })
  @MaxLength(Math.ceil((MAXIMO_FOTO_BYTES * 4) / 3) + 40, { each: true })
  fotos!: string[];
}

class RechazoDto {
  @IsString() @MinLength(3) @MaxLength(1000) motivo!: string;
}

/** Propuestas de cambio a un nodo compartido y su revisión. */
@Public()
@SkipThrottle()
@UseGuards(ClaveBetaGuard)
@Controller('beta/nodos/:id/propuestas')
export class PropuestasController {
  constructor(private readonly propuestas: PropuestasService) {}

  @Get()
  listar(@Tecnico() t: TecnicoBeta, @Param('id') id: string) {
    return this.propuestas.listar(t, id);
  }

  @Post()
  @HttpCode(200)
  crear(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Body() d: PropuestaDto,
  ) {
    return this.propuestas.crear(t, id, d);
  }

  @Get(':p')
  leer(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Param('p') p: string,
  ) {
    return this.propuestas.leer(t, id, p);
  }

  @Post(':p/aprobar')
  @HttpCode(200)
  aprobar(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Param('p') p: string,
  ) {
    return this.propuestas.aprobar(t, id, p);
  }

  @Post(':p/rechazar')
  @HttpCode(200)
  rechazar(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Param('p') p: string,
    @Body() d: RechazoDto,
  ) {
    return this.propuestas.rechazar(t, id, p, d.motivo);
  }

  @Post(':p/retirar')
  @HttpCode(200)
  retirar(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Param('p') p: string,
  ) {
    return this.propuestas.retirar(t, id, p);
  }
}
