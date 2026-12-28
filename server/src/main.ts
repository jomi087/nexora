import * as dotenv from 'dotenv';
import * as path from 'path';

// Load environment variables before NestJS provider instantiation
const nodeEnv = process.env.NODE_ENV || 'development';
dotenv.config({
  path: [
    path.resolve(process.cwd(), `.env.${nodeEnv}`),
    path.resolve(process.cwd(), 'server', `.env.${nodeEnv}`),
    path.resolve(process.cwd(), '.env'),
    path.resolve(process.cwd(), 'server', '.env'),
  ],
});

import { NestFactory } from '@nestjs/core';
import { ValidationPipe } from '@nestjs/common';
import { AppModule } from './app.module.js';
import { corsConfig } from './config/cors.config.js';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  app.enableCors(corsConfig);

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
      forbidNonWhitelisted: false,
    }),
  );

  const PORT = process.env.PORT || 3000;
  app.setGlobalPrefix('api/v1');

  await app.listen(PORT, () =>
    console.log(`Server listening at http://localhost:${PORT}/api/v1`),
  );
}
await bootstrap();
