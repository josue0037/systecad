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
import { CreateEnlaceDto } from './dto/create-enlace.dto';
import { UpdateEnlaceDto } from './dto/update-enlace.dto';
import { EnlacesService } from './enlaces.service';

@Controller('enlaces')
@Roles(Role.ADMINISTRADOR)
export class EnlacesController {
  constructor(private readonly enlaces: EnlacesService) {}

  @Post()
  create(@Body() dto: CreateEnlaceDto) {
    return this.enlaces.create(dto);
  }

  @Get()
  findAll() {
    return this.enlaces.findAll();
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