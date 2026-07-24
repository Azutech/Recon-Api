import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ZodValidationPipe } from 'nestjs-zod';
// import cookieParser from 'cookie-parser';
const cookieParser = require('cookie-parser');
import { AppModule } from './app.module';
import { ConfigService } from '@nestjs/config';
import { HttpLogger } from './common/middleware/http-logger.middleware';
import { GlobalExceptionFilter } from './common/response.middleware';

async function bootstrap() {
  const logger = new Logger('Recon-App-V1');

  const app = await NestFactory.create<NestExpressApplication>(AppModule);
  app.setGlobalPrefix('api/v1');

  const configService = app.get(ConfigService);
  app.set('trust proxy', 1); // trust first proxy (nginx, railway, render)
  app.use(cookieParser()); // ← must be before anything else

  app.setGlobalPrefix('api/v1');
  app.use(new HttpLogger().use);
  app.useGlobalFilters(new GlobalExceptionFilter());
  app.useGlobalPipes(new ZodValidationPipe());
  app.enableCors({
    origin: '*', // Allow all origins
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-requested-with'],
    credentials: true,
    maxAge: 3600,
  });

  const port = configService.getOrThrow<string>('PORT');
  await app.listen(port, () => logger.log(`App running on Port: ${port}`));
}
bootstrap();
