import { Module } from '@nestjs/common';
import { PrismaModule } from '../prisma/prisma.module';
import { TopologiaController } from './topologia.controller';
import { TopologiaService } from './topologia.service';

@Module({ imports: [PrismaModule], controllers: [TopologiaController], providers: [TopologiaService] })
export class TopologiaModule {}
