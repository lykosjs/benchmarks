import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule, { logger: false });
  await app.listen(2000);
  console.log('NestJS running on http://localhost:2000');
}

bootstrap().catch((error: unknown) => {
  console.error('[NestJS] Failed to start application:', error);
  process.exit(1);
});
