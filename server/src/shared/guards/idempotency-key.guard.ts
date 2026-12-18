import {
  BadRequestException,
  CanActivate,
  ExecutionContext,
  Injectable,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { Observable } from 'rxjs';
import { REQUIRE_IDEMPOTENCY_KEY } from '../decorators';

const UUID_V4_REGEX =
  /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

@Injectable()
export class IdempotencyKeyGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(
    context: ExecutionContext,
  ): boolean | Promise<boolean> | Observable<boolean> {
    const isRequired = this.reflector.getAllAndOverride<boolean>(
      REQUIRE_IDEMPOTENCY_KEY,
      [context.getHandler(), context.getClass()],
    );

    if (!isRequired) return true;

    const request = context.switchToHttp().getRequest<Request>();
    const key = request.headers['idempotency-key'];
    const isNotValid = typeof key !== 'string' || !key.trim();

    if (isNotValid) {
      throw new BadRequestException('Idempotency-Key header is required');
    }

    if (!UUID_V4_REGEX.test(key)) {
      throw new BadRequestException('Idempotency-Key must be a valid UUID v4');
    }

    return true;
  }
}
