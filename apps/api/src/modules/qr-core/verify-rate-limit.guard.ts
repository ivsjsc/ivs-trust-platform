import { CanActivate, ExecutionContext, HttpException, HttpStatus, Injectable } from '@nestjs/common';
import type { Request } from 'express';
import { getClientIp } from '../scan/request-sanitizer';
import { RedisRateLimitService } from './redis-rate-limit.service';

@Injectable()
export class VerifyRateLimitGuard implements CanActivate {
  constructor(private readonly rateLimitService: RedisRateLimitService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<Request>();
    const windowSeconds = Number(process.env.RATE_LIMIT_VERIFY_WINDOW_SECONDS ?? 60);
    const limit = Number(process.env.RATE_LIMIT_VERIFY_MAX_REQUESTS ?? 60);
    const ip = getClientIp(request);
    const allowed = await this.rateLimitService.consume(`rate-limit:verify:${ip}`, limit, windowSeconds);

    if (!allowed) {
      throw new HttpException('Too many verification requests. Try again later.', HttpStatus.TOO_MANY_REQUESTS);
    }

    return true;
  }
}
