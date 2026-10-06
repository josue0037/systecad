import { Body, Controller, Get, Param, Post, Put, Query, Req } from '@nestjs/common';
import { Role } from '@compuzells/db';
import { Roles } from '../auth/decorators/roles.decorator';
import type { AuthUser } from '../auth/jwt.strategy';
import { CatalogoFichasService } from './catalogo-fichas.service';
import { EntradaGeneralDto, ModeloGeneralDto } from './catalogo-general.dto';
import { CatalogoGeneralService } from './catalogo-general.service';

@Controller('catalogo-general')
export class CatalogoGeneralController {
  constructor(private readonly service: CatalogoGeneralService, private readonly fichas: CatalogoFichasService) {}
  @Get() obtener(@Req() req: { user: AuthUser }) { return this.service.obtener(req.user.rol); }
  @Get('fichas')
  verFichas(@Query('modelos') modelos: string, @Req() req: { user: AuthUser }) { return this.fichas.verLote(modelos ?? '', req.user); }
  @Get('modelos/:id/ficha')
  verFicha(@Param('id') id: string, @Req() req: { user: AuthUser }) { return this.fichas.ver(id, req.user); }
  @Put('modelos/:id/ficha') @Roles(Role.ADMINISTRADOR, Role.TECNICO_EXPERTO)
  guardarFicha(@Param('id') id: string, @Body() cuerpo: unknown, @Req() req: { user: AuthUser }) { return this.fichas.guardar(id, cuerpo, req.user); }
  @Post('modelos/:id/ficha/enviar-revision') @Roles(Role.ADMINISTRADOR, Role.TECNICO_EXPERTO)
  enviarFicha(@Param('id') id: string, @Req() req: { user: AuthUser }) { return this.fichas.enviarRevision(id, req.user); }
  @Post('modelos/:id/ficha/validar') @Roles(Role.TECNICO_EXPERTO)
  validarFicha(@Param('id') id: string, @Req() req: { user: AuthUser }) { return this.fichas.validar(id, req.user); }
  @Post('modelos/:id/ficha/rechazar') @Roles(Role.TECNICO_EXPERTO)
  rechazarFicha(@Param('id') id: string, @Body() cuerpo: { motivo?: string }, @Req() req: { user: AuthUser }) { return this.fichas.rechazar(id, cuerpo?.motivo ?? '', req.user); }
  @Post('modelos') @Roles(Role.ADMINISTRADOR)
  crearModelo(@Body() dto: ModeloGeneralDto) { return this.service.guardarModelo(dto); }
  @Put('modelos/:id') @Roles(Role.ADMINISTRADOR)
  editarModelo(@Param('id') id: string, @Body() dto: ModeloGeneralDto) { return this.service.guardarModelo(dto, id); }
  @Post('categorias') @Roles(Role.ADMINISTRADOR)
  crearEntrada(@Body() dto: EntradaGeneralDto) { return this.service.guardarEntrada(dto); }
  @Put('categorias/:id') @Roles(Role.ADMINISTRADOR)
  editarEntrada(@Param('id') id: string, @Body() dto: EntradaGeneralDto) { return this.service.guardarEntrada(dto, id); }
}
