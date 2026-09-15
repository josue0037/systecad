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
import { CreateDocumentoDto } from './dto/create-documento.dto';
import { UpdateDocumentoDto } from './dto/update-documento.dto';
import { DocumentosService } from './documentos.service';

@Controller('documentos')
@Roles(Role.ADMINISTRADOR)
export class DocumentosController {
  constructor(private readonly documentos: DocumentosService) {}

  @Post()
  create(@Body() dto: CreateDocumentoDto) {
    return this.documentos.create(dto);
  }

  @Get()
  findAll() {
    return this.documentos.findAll();
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.documentos.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateDocumentoDto) {
    return this.documentos.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.documentos.remove(id);
  }
}