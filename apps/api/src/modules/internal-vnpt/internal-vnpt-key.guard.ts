import { CanActivate, ExecutionContext, ForbiddenException, Injectable } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

@Injectable()
export class InternalVnptKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.INTERNAL_SYNC_KEY;
    const request = context.switchToHttp().getRequest<Request>();
    const provided = request.header('x-internal-sync-key') ?? request.header('x-internal-key') ?? '';

    if (!expected || !safeEqual(provided, expected)) {
      throw new ForbiddenException('Forbidden');
    }

    return true;
  }
}

function safeEqual(a: string, b: string): boolean {
  const bufferA = Buffer.from(a, 'utf8');
  const bufferB = Buffer.from(b, 'utf8');
  if (bufferA.length !== bufferB.length) {
    return false;
  }

  return timingSafeEqual(bufferA, bufferB);
}
