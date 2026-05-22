import { Injectable, OnModuleDestroy } from '@nestjs/common';
import Redis from 'ioredis';

@Injectable()
export class RedisRateLimitService implements OnModuleDestroy {
  private readonly redis?: Redis;

  constructor() {
    if (process.env.REDIS_URL && process.env.RATE_LIMIT_DISABLED !== 'true') {
      this.redis = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false
      });
    }
  }

  async consume(key: string, limit: number, windowSeconds: number): Promise<boolean> {
    if (!this.redis) {
      return true;
    }

    const count = await this.redis.incr(key);

    if (count === 1) {
      await this.redis.expire(key, windowSeconds);
    }

    return count <= limit;
  }

  async onModuleDestroy(): Promise<void> {
    await this.redis?.quit();
  }
}
