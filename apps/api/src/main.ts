import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { validateStartupEnv } from './config/startup-env.validation';

async function bootstrap(): Promise<void> {
  validateStartupEnv();

  const app = await NestFactory.create(AppModule);
  const frontendOrigins = parseFrontendOrigins(process.env.FRONTEND_ORIGINS);

  if (frontendOrigins.length > 0) {
    app.enableCors({
      origin: frontendOrigins,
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

void bootstrap();
