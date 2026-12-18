import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  IChatProps,
  IStartSession,
  IStartSessionProps,
} from '../interfaces/chat-service.interface';

@Injectable()
export class ChatService {
  constructor(private readonly prisma: PrismaService) {}

  async startSession({
    idempotencyKey,
  }: IStartSessionProps): Promise<IStartSession> {
    const existingSession = await this.prisma.chatSession.findUnique({
      where: { idempotencyKey },
      select: { id: true },
    });

    if (existingSession) return { id: existingSession.id };

    const session = await this.prisma.chatSession.create({
      data: { idempotencyKey },
      select: { id: true },
    });

    return { id: session.id };
  }

  async chat({
    message,
    idempotencyKey,
    sessionId,
  }: IChatProps): Promise<void> {
    const chat = await this.prisma.chat.findUnique({
      where: { idempotencyKey },
    });

    if (chat) return;

    await this.prisma.chat.create({
      data: {
        idempotencyKey,
        message: message,
        chatSessionId: sessionId,
      },
    });
  }
}
