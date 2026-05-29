import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { validateStartupEnv } from './config/startup-env.validation';

async function bootstrap(): Promise<void> {
  validateStartupEnv();

  const app = await NestFactory.create(AppModule);
  const frontendOrigins = parseFrontendOrigins(process.env.FRONTEND_ORIGINS);

  // Enable CORS with explicit origins if provided, otherwise use safe defaults
  const corsOrigins = frontendOrigins.length > 0
    ? frontendOrigins
    : getDefaultFrontendOrigins();

  if (corsOrigins.length > 0) {
    app.enableCors({
      origin: corsOrigins,
      credentials: true
    });
  }

  const port = Number(process.env.PORT) || 3000;
  await app.listen(port, '0.0.0.0');
}

function parseFrontendOrigins(value: string | undefined): string[] {
  return (value ?? '')
    .split(',')
    .map((origin) => origin.trim())
    .filter((origin) => origin.length > 0);
}

function getDefaultFrontendOrigins(): string[] {
  // Safe defaults for known frontend deployments
  return [
    'https://qr.acfmart.vn',
    'https://acfmart.vn',
    'https://www.acfmart.vn',
    'https://acfmart.store',
    'https://www.acfmart.store',
    'https://acfmart.cloud',
    'https://acfmart.online',
    'https://qrverifiedbyivs.web.app',
    'https://acfmart.web.app',
    'https://acfmartstore.web.app',
    'https://acfmartcloud.web.app',
    'https://acfmartonline.web.app'
  ];
}

void bootstrap();
