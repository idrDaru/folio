import { Injectable } from '@nestjs/common';
import { PrismaService } from '../../prisma/prisma.service';
import {
  IChatProps,
  IStartSession,
  IStartSessionProps,
} from '../interfaces/chat-service.interface';
import { ChatRepository } from '../repositories';

@Injectable()
export class ChatService {
  constructor(
    private readonly prisma: PrismaService,
    private readonly chatRepository: ChatRepository,
  ) {}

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
    await this.chatRepository.saveChat({ idempotencyKey, message, sessionId });
  }
}
