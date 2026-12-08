import { Module } from '@nestjs/common';
import { BetaController } from './beta.controller';
import { BetaService } from './beta.service';
import { NodosController } from './nodos.controller';
import { NodosService } from './nodos.service';

@Module({
  controllers: [BetaController, NodosController],
  providers: [BetaService, NodosService],
})
export class BetaModule {}
