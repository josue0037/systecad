import { CatalogoGeneralController } from './catalogo-general.controller';
import { CatalogoGeneralService } from './catalogo-general.service';
import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { TopologiaController } from './topologia.controller';
import { TopologiaService } from './topologia.service';

@Module({ imports: [PrismaModule], controllers: [TopologiaController, CatalogoGeneralController], providers: [TopologiaService, CatalogoGeneralService] })
export class TopologiaModule {}
