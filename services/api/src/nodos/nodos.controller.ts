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
import { BuscarRadioDto } from './dto/buscar-radio.dto';
import { CreateNodoDto } from './dto/create-nodo.dto';
import { UpdateNodoDto } from './dto/update-nodo.dto';
import { NodosService } from './nodos.service';

@Controller('nodos')
@Roles(Role.ADMINISTRADOR)
export class NodosController {
  constructor(private readonly nodos: NodosService) {}

  @Post()
  create(@Body() dto: CreateNodoDto) {
    return this.nodos.create(dto);
  }

  @Get()
  findAll(@Query('buscar') buscar?: string) {
    return this.nodos.findAll(buscar);
  }

  // IMPORTANTE: declarar antes de @Get(':id') para no capturar 'radio' como id
  @Get('radio')
  porRadio(@Query() dto: BuscarRadioDto) {
    return this.nodos.porRadio(dto);
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.nodos.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateNodoDto) {
    return this.nodos.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.nodos.remove(id);
  }
}