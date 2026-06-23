import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create(AppModule);

  // Enable Cross-Origin Resource Sharing
  app.enableCors({
    origin: '*',
    credentials: true,
  });

  // Set global route prefix
  app.setGlobalPrefix('api');

  // Enforce DTO validation constraints
  app.useGlobalPipes(new ValidationPipe({ transform: true }));

  const port = process.env.PORT || 3001;
  await app.listen(port);
  console.log(`[DeviceHub Backend] Listening on http://localhost:${port}/api`);
}
bootstrap();
