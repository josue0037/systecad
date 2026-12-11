import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseIntPipe,
  Post,
  UseGuards,
} from '@nestjs/common';
import { SkipThrottle } from '@nestjs/throttler';
import {
  IsArray,
  IsEmail,
  IsIn,
  IsInt,
  IsString,
  MaxLength,
  Min,
} from 'class-validator';
import { Public } from '../auth/decorators/public.decorator';
import { ClaveBetaGuard } from './clave-beta.guard';
import { MAXIMO_NODO, NodosService } from './nodos.service';
import { Tecnico, type TecnicoBeta } from './tecnico.decorator';

class CrearNodoDto {
  @IsString() @MaxLength(MAXIMO_NODO) datos!: string;
}

class PublicarDto {
  @IsInt() @Min(1) base!: number;
  @IsString() @MaxLength(MAXIMO_NODO) datos!: string;
  @IsString() @MaxLength(2000) texto!: string;
}

class RestaurarDto {
  @IsString() @MaxLength(1000) motivo!: string;
}

class ArchivarDto {
  @IsString() @MaxLength(500) motivo!: string;
}

class AccesoDto {
  @IsIn(['todos', 'restringido']) visibilidad!: 'todos' | 'restringido';
  @IsArray() @IsEmail({}, { each: true }) correos!: string[];
}

/** Nodos compartidos de la beta. Mismo candado que /api/beta (clave compartida + técnico en encabezados). */
@Public()
@SkipThrottle()
@UseGuards(ClaveBetaGuard)
@Controller('beta/nodos')
export class NodosController {
  constructor(private readonly nodos: NodosService) {}

  @Get()
  listar(@Tecnico() t: TecnicoBeta) {
    return this.nodos.listar(t);
  }

  @Post()
  @HttpCode(200)
  crear(@Tecnico() t: TecnicoBeta, @Body() d: CrearNodoDto) {
    return this.nodos.crear(t, d.datos);
  }

  @Get(':id')
  actual(@Tecnico() t: TecnicoBeta, @Param('id') id: string) {
    return this.nodos.version(t, id);
  }

  @Get(':id/versiones')
  versiones(@Tecnico() t: TecnicoBeta, @Param('id') id: string) {
    return this.nodos.versiones(t, id);
  }

  @Get(':id/versiones/:n')
  version(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Param('n', ParseIntPipe) n: number,
  ) {
    return this.nodos.version(t, id, n);
  }

  /** Solo validadores: cambio directo, sin revisión ni fotos. */
  @Post(':id/publicar')
  @HttpCode(200)
  publicar(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Body() d: PublicarDto,
  ) {
    return this.nodos.publicar(t, id, d);
  }

  /** Solo validadores: publica de nuevo una versión anterior. */
  @Post(':id/versiones/:n/restaurar')
  @HttpCode(200)
  restaurar(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Param('n', ParseIntPipe) n: number,
    @Body() d: RestaurarDto,
  ) {
    return this.nodos.restaurar(t, id, n, d.motivo);
  }

  /** Solo validadores: ocultar un nodo (repetido, de prueba…) sin borrarlo. */
  @Post(':id/archivar')
  @HttpCode(200)
  archivar(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Body() d: ArchivarDto,
  ) {
    return this.nodos.archivar(t, id, d.motivo);
  }

  @Post(':id/recuperar')
  @HttpCode(200)
  recuperar(@Tecnico() t: TecnicoBeta, @Param('id') id: string) {
    return this.nodos.recuperar(t, id);
  }

  @Post(':id/acceso')
  @HttpCode(200)
  acceso(
    @Tecnico() t: TecnicoBeta,
    @Param('id') id: string,
    @Body() d: AccesoDto,
  ) {
    return this.nodos.acceso(t, id, d.visibilidad, d.correos);
  }
}
