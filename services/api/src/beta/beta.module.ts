import { Module } from '@nestjs/common';
import { AvisosController } from './avisos.controller';
import { AvisosService } from './avisos.service';
import { BetaController } from './beta.controller';
import { BetaService } from './beta.service';
import { NodosController } from './nodos.controller';
import { NodosService } from './nodos.service';

@Module({
  controllers: [BetaController, NodosController, AvisosController],
  providers: [BetaService, NodosService, AvisosService],
})
export class BetaModule {}
