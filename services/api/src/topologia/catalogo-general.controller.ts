import { Body, Controller, Get, Param, Post, Put } from '@nestjs/common';
import { Role } from '@compuzells/db';
import { Roles } from '../auth/decorators/roles.decorator';
import { EntradaGeneralDto, ModeloGeneralDto } from './catalogo-general.dto';
import { CatalogoGeneralService } from './catalogo-general.service';

@Controller('catalogo-general')
export class CatalogoGeneralController {
  constructor(private readonly service: CatalogoGeneralService) {}
  @Get() obtener() { return this.service.obtener(); }
  @Post('modelos') @Roles(Role.ADMINISTRADOR)
  crearModelo(@Body() dto: ModeloGeneralDto) { return this.service.guardarModelo(dto); }
  @Put('modelos/:id') @Roles(Role.ADMINISTRADOR)
  editarModelo(@Param('id') id: string, @Body() dto: ModeloGeneralDto) { return this.service.guardarModelo(dto, id); }
  @Post('categorias') @Roles(Role.ADMINISTRADOR)
  crearEntrada(@Body() dto: EntradaGeneralDto) { return this.service.guardarEntrada(dto); }
  @Put('categorias/:id') @Roles(Role.ADMINISTRADOR)
  editarEntrada(@Param('id') id: string, @Body() dto: EntradaGeneralDto) { return this.service.guardarEntrada(dto, id); }
}
