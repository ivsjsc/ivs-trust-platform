import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisRateLimitService implements OnModuleDestroy {
  private readonly redis?: Redis;
  private readonly localCounters = new Map<string, { count: number; resetAt: number }>();

  constructor() {
    if (process.env.REDIS_URL && process.env.RATE_LIMIT_DISABLED !== 'true') {
      this.redis = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false
      });
      this.redis.on('error', () => undefined);
    }
  }

  async consume(key: string, limit: number, windowSeconds: number): Promise<boolean> {
    if (!this.redis) {
      return this.consumeLocal(key, limit, windowSeconds);
    }

    try {
      const count = await this.redis.incr(key);

      if (count === 1) {
        await this.redis.expire(key, windowSeconds);
      }

      return count <= limit;
    } catch {
      return this.consumeLocal(key, limit, windowSeconds);
    }
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis?.quit();
  }

  private consumeLocal(key: string, limit: number, windowSeconds: number): boolean {
    const now = Date.now();
    const existing = this.localCounters.get(key);

    if (!existing || existing.resetAt <= now) {
      this.localCounters.set(key, {
        count: 1,
        resetAt: now + windowSeconds * 1000
      });
      return true;
    }

    existing.count += 1;
    return existing.count <= limit;
  }
}
