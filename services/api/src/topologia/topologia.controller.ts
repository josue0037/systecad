import { Body, Controller, Get, Param, Put } from '@nestjs/common';
import { Role } from '@compuzells/db';
import { Roles } from '../auth/decorators/roles.decorator';
import { GuardarTopologiaDto } from './topologia.dto';
import { TopologiaService } from './topologia.service';

@Controller('topologia')
export class TopologiaController {
  constructor(private readonly service: TopologiaService) {}

  @Get('dispositivos')
  dispositivos() {
    return this.service.dispositivos();
  }

  @Get(':nodoId')
  obtener(@Param('nodoId') nodoId: string) {
    return this.service.obtener(nodoId);
  }

  @Put(':nodoId')
  @Roles(Role.ADMINISTRADOR)
  guardar(@Param('nodoId') nodoId: string, @Body() dto: GuardarTopologiaDto) {
    return this.service.guardar(nodoId, dto);
  }
}
