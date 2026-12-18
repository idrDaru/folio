import { NestFactory } from '@nestjs/core';
import { AppModule } from './app/app.module';
import { ConfigService } from '@nestjs/config';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  const configService = app.get(ConfigService);

  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  const appPort = configService.get('APP_PORT');
  const appAllowedOrigin = configService.get<string>('APP_ALLOWED_ORIGIN');
  const origin = appAllowedOrigin
    ? appAllowedOrigin.split(',').map((origin) => origin.trim())
    : '*';
  app.enableCors({ origin });

  await app.listen(appPort ?? 3000);
}
bootstrap();
