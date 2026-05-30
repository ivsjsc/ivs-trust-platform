import { CanActivate, ExecutionContext, Injectable, UnauthorizedException } from '@nestjs/common';
import { timingSafeEqual } from 'crypto';
import type { Request } from 'express';

/**
 * Bảo vệ các endpoint server-to-server nội bộ (vd đồng bộ catalog từ Cloud Function)
 * bằng shared secret trong header `x-internal-key`, đối chiếu với env INTERNAL_SYNC_KEY.
 * Nếu env chưa cấu hình thì luôn từ chối.
 */
@Injectable()
export class InternalKeyGuard implements CanActivate {
  canActivate(context: ExecutionContext): boolean {
    const expected = process.env.INTERNAL_SYNC_KEY;
    if (!expected) {
      throw new UnauthorizedException('Internal sync is not configured');
    }

    const request = context.switchToHttp().getRequest<Request>();
    const provided = request.header('x-internal-key') ?? '';

    if (!safeEqual(provided, expected)) {
      throw new UnauthorizedException('Invalid internal key');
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
