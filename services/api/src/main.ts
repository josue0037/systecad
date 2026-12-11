import 'dotenv/config';
import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { AppModule } from './app.module';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  // 6 MB: una propuesta lleva el nodo (hasta 1.5 MB) y 4 fotos de ~560 KB (en base64)
  app.useBodyParser('json', { limit: '6mb' });
  app.setGlobalPrefix('api');

  // CORS con whitelist. En prod se exige CORS_ORIGINS; en dev se acepta
  // cualquier origen localhost y la lista por default (web admin estático).
  const allowedOrigins = (
    process.env.CORS_ORIGINS ?? 'http://localhost:8081,http://127.0.0.1:8081'
  )
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const isProd = process.env.NODE_ENV === 'production';
  app.enableCors({
    origin(
      origin: string | undefined,
      cb: (err: Error | null, allow?: boolean) => void,
    ) {
      // Requests sin Origin (curl, clientes de servicio) pasan
      if (!origin) return cb(null, true);
      if (allowedOrigins.includes(origin)) return cb(null, true);
      // Dev: cualquier localhost/127.0.0.1 con cualquier puerto
      if (
        !isProd &&
        /^https?:\/\/(localhost|127\.0\.0\.1)(:\d+)?$/.test(origin)
      ) {
        return cb(null, true);
      }
      // Denegar sin error → Express responde 403 "Not allowed by CORS"
      cb(null, false);
    },
    credentials: true,
  });
  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port);
  console.log(`🚀 COMPUZELLS API escuchando en http://localhost:${port}/api`);
}
void bootstrap();
