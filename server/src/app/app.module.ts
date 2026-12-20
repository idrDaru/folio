import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { ConfigModule } from '@nestjs/config';
import { DatasetModule } from '../datasets/dataset.module';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ChatModule } from '../chat/chat.module';
import { AiModule } from '../ai/ai.module';
import { APP_GUARD } from '@nestjs/core';
import { IdempotencyKeyGuard } from '../shared/guards';

@Module({
  imports: [
    ConfigModule.forRoot({ isGlobal: true }),
    EventEmitterModule.forRoot({
      wildcard: false,
      global: true,
      delimiter: '.',
    }),
    DatasetModule,
    ChatModule,
    AiModule,
  ],
  controllers: [AppController],
  providers: [
    AppService,
    { provide: APP_GUARD, useClass: IdempotencyKeyGuard },
  ],
})
export class AppModule {}
