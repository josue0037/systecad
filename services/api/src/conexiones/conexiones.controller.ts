import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { Role } from '@compuzells/db';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateConexionDto } from './dto/create-conexion.dto';
import { UpdateConexionDto } from './dto/update-conexion.dto';
import { ConexionesService } from './conexiones.service';

@Controller('conexiones')
@Roles(Role.ADMINISTRADOR)
export class ConexionesController {
  constructor(private readonly conexiones: ConexionesService) {}

  @Post()
  create(@Body() dto: CreateConexionDto) {
    return this.conexiones.create(dto);
  }

  @Get()
  findAll() {
    return this.conexiones.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.conexiones.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateConexionDto) {
    return this.conexiones.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.conexiones.remove(id);
  }
}