import { Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { APP_GUARD } from '@nestjs/core';
import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { PrismaModule } from './prisma/prisma.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { RolesGuard } from './auth/guards/roles.guard';
import { NodosModule } from './nodos/nodos.module';
import { EnlacesModule } from './enlaces/enlaces.module';
import { ReportesModule } from './reportes/reportes.module';
import { UsuariosModule } from './usuarios/usuarios.module';
import { DocumentosModule } from './documentos/documentos.module';
import { HealthController } from './health.controller';
import { TopologiaModule } from './topologia/topologia.module';
import { BetaModule } from './beta/beta.module';

@Module({
  imports: [
    // isGlobal: carga .env y expone process.env en toda la app
    ConfigModule.forRoot({ isGlobal: true }),
    // Rate limiting global (100 req/min por IP); login tiene límite propio más estricto
    ThrottlerModule.forRoot({
      throttlers: [{ name: 'default', ttl: 60_000, limit: 100 }],
    }),
    PrismaModule,
    AuthModule,
    NodosModule,
    EnlacesModule,
    ReportesModule,
    UsuariosModule,
    DocumentosModule,
    TopologiaModule,
    BetaModule,
  ],
  controllers: [HealthController],
  providers: [
    // Rate limit primero (bloquea antes de gastar auth), luego JWT y roles.
    // Endpoints públicos se marcan con @Public()
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useClass: JwtAuthGuard },
    { provide: APP_GUARD, useClass: RolesGuard },
  ],
})
export class AppModule {}
