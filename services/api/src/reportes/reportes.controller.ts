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
import { CreateReporteDto } from './dto/create-reporte.dto';
import { UpdateReporteDto } from './dto/update-reporte.dto';
import { ReportesService } from './reportes.service';

@Controller('reportes')
@Roles(Role.ADMINISTRADOR)
export class ReportesController {
  constructor(private readonly reportes: ReportesService) {}

  @Post()
  create(@Body() dto: CreateReporteDto) {
    return this.reportes.create(dto);
  }

  @Get()
  findAll(
    @Query('estadoReporte') estadoReporte?: string,
    @Query('tipoReporte') tipoReporte?: string,
  ) {
    return this.reportes.findAll({ estadoReporte, tipoReporte });
  }

  @Get(':id')
  findOne(@Param('id') id: string) {
    return this.reportes.findOne(id);
  }

  @Patch(':id')
  update(@Param('id') id: string, @Body() dto: UpdateReporteDto) {
    return this.reportes.update(id, dto);
  }

  @Delete(':id')
  remove(@Param('id') id: string) {
    return this.reportes.remove(id);
  }
}