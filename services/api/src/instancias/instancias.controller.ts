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
import { CreateInstanciaDto } from './dto/create-instancia.dto';
import { UpdateInstanciaDto } from './dto/update-instancia.dto';
import { InstanciasService } from './instancias.service';

@Controller('instancias')
@Roles(Role.ADMINISTRADOR)
export class InstanciasController {
  constructor(private readonly instancias: InstanciasService) {}

  @Post()
  create(@Body() dto: CreateInstanciaDto) {
    return this.instancias.create(dto);
  }

  @Get()
  findAll() {
    return this.instancias.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.instancias.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateInstanciaDto) {
    return this.instancias.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.instancias.remove(id);
  }
}