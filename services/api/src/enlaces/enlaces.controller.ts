import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
  ParseUUIDPipe,
} from '@nestjs/common';
import { Role } from '@compuzells/db';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateEnlaceDto } from './dto/create-enlace.dto';
import { UpdateEnlaceDto } from './dto/update-enlace.dto';
import { CrearConexionNodoDto } from './dto/conexion-nodo.dto';
import { EnlacesService } from './enlaces.service';

@Controller('enlaces')
@Roles(Role.ADMINISTRADOR)
export class EnlacesController {
  constructor(private readonly enlaces: EnlacesService) {}

  @Post()
  create(@Body() dto: CreateEnlaceDto) {
    return this.enlaces.create(dto);
  }

  @Post('conexion-nodo')
  conexionNodo(@Body() dto: CrearConexionNodoDto) {
    return this.enlaces.conexionNodo(dto);
  }

  @Get()
  findAll(@Query('nodoId', new ParseUUIDPipe({ optional: true })) nodoId?: string) {
    return this.enlaces.findAll(nodoId);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.enlaces.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateEnlaceDto) {
    return this.enlaces.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.enlaces.remove(id);
  }
}