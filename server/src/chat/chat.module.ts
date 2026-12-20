import { Module } from '@nestjs/common';
import { ChatService } from './services/chat.service';
import { ChatController } from './controllers';
import { PrismaModule } from '../prisma/prisma.module';
import { ChatRepository } from './repositories';

@Module({
  imports: [PrismaModule],
  providers: [ChatService, ChatRepository],
  controllers: [ChatController],
})
export class ChatModule {}
