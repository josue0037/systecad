import { Module } from '@nestjs/common';
import { AvisosController } from './avisos.controller';
import { AvisosService } from './avisos.service';
import { BetaController } from './beta.controller';
import { BetaService } from './beta.service';
import { NodosController } from './nodos.controller';
import { NodosService } from './nodos.service';
import { PropuestasController } from './propuestas.controller';
import { PropuestasService } from './propuestas.service';
import { PracticaService } from './practica.service';
import { TecnicosController } from './tecnicos.controller';
import { TecnicosService } from './tecnicos.service';

@Module({
  controllers: [
    BetaController,
    NodosController,
    AvisosController,
    PropuestasController,
    TecnicosController,
  ],
  providers: [
    BetaService,
    NodosService,
    AvisosService,
    PropuestasService,
    TecnicosService,
    PracticaService,
  ],
})
export class BetaModule {}
