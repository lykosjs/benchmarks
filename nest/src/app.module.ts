import { Module } from '@nestjs/common';
import { AppController } from './app.controller.js';
import { AuthGuard } from './auth.guard.js';
import { AppGateway } from './app.gateway.js';

@Module({
  controllers: [AppController],
  providers: [AppGateway, AuthGuard],
})
export class AppModule {}
