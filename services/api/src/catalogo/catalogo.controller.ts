import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { Role } from '@compuzells/db';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateCatalogoDto } from './dto/create-catalogo.dto';
import { UpdateCatalogoDto } from './dto/update-catalogo.dto';
import { CatalogoService } from './catalogo.service';

@Controller('catalogo')
@Roles(Role.ADMINISTRADOR)
export class CatalogoController {
  constructor(private readonly catalogo: CatalogoService) {}

  @Post()
  create(@Body() dto: CreateCatalogoDto) {
    return this.catalogo.create(dto);
  }

  @Get()
  findAll(
    @Query('marca') marca?: string,
    @Query('tipoDispositivo') tipoDispositivo?: string,
    @Query('clasificacion') clasificacion?: string,
    @Query('buscar') buscar?: string,
  ) {
    return this.catalogo.findAll({ marca, tipoDispositivo, clasificacion, buscar });
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.catalogo.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateCatalogoDto) {
    return this.catalogo.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.catalogo.remove(id);
  }
}