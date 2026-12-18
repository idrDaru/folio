import {
  Body,
  Controller,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
} from '@nestjs/common';
import { ChatDto } from './dtos';
import { ChatService } from '../../services';
import { RequireIdempotencyKey } from '../../../shared/decorators';

@Controller('chats')
export class ChatController {
  constructor(private readonly chatService: ChatService) {}

  @Post()
  @RequireIdempotencyKey()
  startSession(@Headers('idempotency-key') idempotencyKey: string) {
    return this.chatService.startSession({ idempotencyKey });
  }

  @Post(':sessionId')
  @HttpCode(202)
  @RequireIdempotencyKey()
  chat(
    @Headers('idempotency-key') idempotencyKey: string,
    @Param('sessionId', ParseUUIDPipe) sessionId: string,
    @Body() body: ChatDto,
  ) {
    return this.chatService.chat({
      message: body.message,
      idempotencyKey,
      sessionId,
    });
  }
}
