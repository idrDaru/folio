import { PrismaService } from '../../prisma/prisma.service';
import { ISaveChatProps } from '../interfaces/chat-repository.interface';

export class ChatRepository {
  constructor(private readonly prisma: PrismaService) {}

  async saveChat({
    idempotencyKey,
    message,
    sessionId,
  }: ISaveChatProps): Promise<void> {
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
