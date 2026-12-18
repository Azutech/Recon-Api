import { NestFactory } from '@nestjs/core';
import { Logger } from '@nestjs/common';
import { NestExpressApplication } from '@nestjs/platform-express';
import { ZodValidationPipe } from 'nestjs-zod';
import cookieParser = require('cookie-parser');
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
  // The web app's own URL (APP_URL, used in email links) is always allowed, so the
  // site the emails point to can't be blocked by a CORS_ORIGIN that forgot it.
  // Origins never end in a slash, so strip one if the env value has it.
  const allowedOrigins = [
    ...(
      configService.get<string>('CORS_ORIGIN') ?? 'http://localhost:3001'
    ).split(','),
    configService.get<string>('APP_URL') ?? '',
  ]
    .map((o) => o.trim().replace(/\/+$/, ''))
    .filter(Boolean);
  logger.log(`CORS allows: ${allowedOrigins.join(', ')}`);

  app.enableCors({
    // Browsers reject credentialed requests (the refresh cookie) when origin is '*'.
    origin: allowedOrigins,
    methods: ['GET', 'POST', 'PUT', 'DELETE', 'PATCH'],
    allowedHeaders: ['Content-Type', 'Authorization', 'x-requested-with'],
    credentials: true,
    maxAge: 3600,
  });

  const port = configService.getOrThrow<string>('PORT');
  await app.listen(port, () => logger.log(`App running on Port: ${port}`));
}
bootstrap();
