import { Inject, Injectable, Logger, OnModuleDestroy, Optional } from '@nestjs/common';
import Redis from 'ioredis';

export const ANTI_CLONE_REDIS_CLIENT = Symbol('ANTI_CLONE_REDIS_CLIENT');

export interface AntiCloneRedisClient {
  incr(key: string): Promise<number>;
  expire(key: string, seconds: number): Promise<unknown>;
  set(key: string, value: string, expiryMode: 'EX', seconds: number, condition: 'NX'): Promise<'OK' | null>;
  quit?(): Promise<unknown>;
  on?(event: 'error', listener: (error: Error) => void): unknown;
}

export interface AntiCloneScanResult {
  available: boolean;
  exceeded: boolean;
  lockAcquired: boolean;
  count?: number;
  maxScans: number;
  windowSeconds: number;
  windowStart: number;
  counterKey: string;
  lockKey: string;
  dedupeKey: string;
}

@Injectable()
export class AntiCloneScanCounterService implements OnModuleDestroy {
  private readonly logger = new Logger(AntiCloneScanCounterService.name);
  private readonly redis?: AntiCloneRedisClient;
  private readonly ownsRedisClient: boolean;

  constructor(@Optional() @Inject(ANTI_CLONE_REDIS_CLIENT) redisClient?: AntiCloneRedisClient) {
    if (redisClient) {
      this.redis = redisClient;
      this.ownsRedisClient = false;
      return;
    }

    if (process.env.REDIS_URL) {
      this.redis = new Redis(process.env.REDIS_URL, {
        maxRetriesPerRequest: 1,
        enableOfflineQueue: false
      });
      this.redis.on?.('error', () => undefined);
      this.ownsRedisClient = true;
      return;
    }

    this.ownsRedisClient = false;
  }

  async recordScan(input: { publicCode: string; qrCodeId: string; now?: Date }): Promise<AntiCloneScanResult> {
    const windowSeconds = this.getWindowSeconds();
    const maxScans = this.getMaxScans();
    const windowStart = getWindowStart(input.now ?? new Date(), windowSeconds);
    const counterKey = `qrscan:${input.publicCode}:${windowStart}`;
    const lockKey = `qrscan:suspect-lock:${input.qrCodeId}:${windowStart}`;
    const dedupeKey = `SCAN_FREQUENCY:${input.qrCodeId}:${windowStart}`;
    const baseResult: AntiCloneScanResult = {
      available: false,
      exceeded: false,
      lockAcquired: false,
      maxScans,
      windowSeconds,
      windowStart,
      counterKey,
      lockKey,
      dedupeKey
    };

    if (!this.redis) {
      this.logger.warn('Redis unavailable for anti-clone scan counter; skipping automatic suspect marking.');
      return baseResult;
    }

    try {
      const count = await this.redis.incr(counterKey);

      if (count === 1) {
        await this.redis.expire(counterKey, windowSeconds * 2);
      }

      if (count <= maxScans) {
        return {
          ...baseResult,
          available: true,
          count
        };
      }

      const lockResult = await this.redis.set(lockKey, '1', 'EX', windowSeconds * 2, 'NX');

      return {
        ...baseResult,
        available: true,
        exceeded: true,
        lockAcquired: lockResult === 'OK',
        count
      };
    } catch (error) {
      this.logger.warn(
        `Redis anti-clone counter failed; skipping automatic suspect marking. ${error instanceof Error ? error.message : ''}`
      );
      return baseResult;
    }
  }

  getWindowSeconds(): number {
    return readPositiveNumber(
      process.env.ANTI_CLONE_WINDOW_SECONDS,
      readPositiveNumber(process.env.SCAN_FREQUENCY_WINDOW_SECONDS, 60)
    );
  }

  getMaxScans(): number {
    return readPositiveNumber(
      process.env.ANTI_CLONE_MAX_SCANS_PER_WINDOW,
      readPositiveNumber(process.env.SCAN_FREQUENCY_MAX_SCANS, 5)
    );
  }

  async onModuleDestroy(): Promise<void> {
    if (this.ownsRedisClient) {
      await this.redis?.quit?.();
    }
  }
}

function getWindowStart(now: Date, windowSeconds: number): number {
  const epochSeconds = Math.floor(now.getTime() / 1000);
  return Math.floor(epochSeconds / windowSeconds) * windowSeconds;
}

function readPositiveNumber(value: string | undefined, fallback: number): number {
  const parsed = Number(value);
  return Number.isFinite(parsed) && parsed > 0 ? parsed : fallback;
}
