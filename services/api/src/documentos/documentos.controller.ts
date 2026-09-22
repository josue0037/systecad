import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
} from '@nestjs/common';
import { IsInt, IsString, Matches, Max } from 'class-validator';
import { Role } from '@compuzells/db';
import { Roles } from '../auth/decorators/roles.decorator';
import { CreateDocumentoDto } from './dto/create-documento.dto';
import { UpdateDocumentoDto } from './dto/update-documento.dto';
import { DocumentosService } from './documentos.service';

class CrearUrlCargaDto {
  @IsString()
  nombreArchivo: string;

  @IsString()
  @Matches(/^image\//, { message: 'contentType debe ser una imagen' })
  contentType: string;

  @IsInt()
  @Max(10 * 1024 * 1024, { message: 'la imagen supera el tamaño máximo de 10 MB' })
  size: number;
}

@Controller('documentos')
@Roles(Role.ADMINISTRADOR)
export class DocumentosController {
  constructor(private readonly documentos: DocumentosService) {}

  @Post()
  create(@Body() dto: CreateDocumentoDto) {
    return this.documentos.create(dto);
  }

  @Post('upload-url')
  crearUrlCarga(@Body() dto: CrearUrlCargaDto) {
    return this.documentos.crearUrlCarga(dto.nombreArchivo, dto.contentType);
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
