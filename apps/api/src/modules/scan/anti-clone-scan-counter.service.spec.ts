import {
  AntiCloneRedisClient,
  AntiCloneScanCounterService
} from './anti-clone-scan-counter.service';

describe('AntiCloneScanCounterService', () => {
  const previousEnv = process.env;

  beforeEach(() => {
    process.env = {
      ...previousEnv,
      ANTI_CLONE_WINDOW_SECONDS: '60',
      ANTI_CLONE_MAX_SCANS_PER_WINDOW: '2',
      REDIS_URL: ''
    };
  });

  afterAll(() => {
    process.env = previousEnv;
  });

  it('uses an atomic Redis counter and acquires the suspect lock only once per window', async () => {
    const redis = new InMemoryAntiCloneRedis();
    const service = new AntiCloneScanCounterService(redis);
    const now = new Date('2026-05-23T00:00:05.000Z');

    await expect(service.recordScan({ publicCode: 'pub_1', qrCodeId: 'qr_1', now })).resolves.toMatchObject({
      available: true,
      exceeded: false,
      count: 1
    });
    await expect(service.recordScan({ publicCode: 'pub_1', qrCodeId: 'qr_1', now })).resolves.toMatchObject({
      available: true,
      exceeded: false,
      count: 2
    });
    await expect(service.recordScan({ publicCode: 'pub_1', qrCodeId: 'qr_1', now })).resolves.toMatchObject({
      available: true,
      exceeded: true,
      lockAcquired: true,
      count: 3,
      dedupeKey: 'SCAN_FREQUENCY:qr_1:1779494400'
    });
    await expect(service.recordScan({ publicCode: 'pub_1', qrCodeId: 'qr_1', now })).resolves.toMatchObject({
      available: true,
      exceeded: true,
      lockAcquired: false,
      count: 4
    });
    expect(redis.expiredKeys).toContain('qrscan:pub_1:1779494400');
    expect(redis.lockedKeys).toContain('qrscan:suspect-lock:qr_1:1779494400');
  });

  it('does not fail verification when Redis is unavailable', async () => {
    const service = new AntiCloneScanCounterService(new FailingAntiCloneRedis());

    await expect(service.recordScan({ publicCode: 'pub_1', qrCodeId: 'qr_1' })).resolves.toMatchObject({
      available: false,
      exceeded: false,
      lockAcquired: false
    });
  });
});

class InMemoryAntiCloneRedis implements AntiCloneRedisClient {
  readonly expiredKeys: string[] = [];
  readonly lockedKeys: string[] = [];
  private readonly values = new Map<string, number>();

  async incr(key: string): Promise<number> {
    const value = (this.values.get(key) ?? 0) + 1;
    this.values.set(key, value);
    return value;
  }

  async expire(key: string): Promise<number> {
    this.expiredKeys.push(key);
    return 1;
  }

  async set(key: string, _value: string, _expiryMode: 'EX', _seconds: number, _condition: 'NX'): Promise<'OK' | null> {
    void _value;
    void _expiryMode;
    void _seconds;
    void _condition;

    if (this.lockedKeys.includes(key)) {
      return null;
    }

    this.lockedKeys.push(key);
    return 'OK';
  }
}

class FailingAntiCloneRedis implements AntiCloneRedisClient {
  async incr(_key: string): Promise<number> {
    void _key;
    throw new Error('redis unavailable');
  }

  async expire(_key: string, _seconds: number): Promise<number> {
    void _key;
    void _seconds;
    return 0;
  }

  async set(_key: string, _value: string, _expiryMode: 'EX', _seconds: number, _condition: 'NX'): Promise<'OK' | null> {
    void _key;
    void _value;
    void _expiryMode;
    void _seconds;
    void _condition;
    return null;
  }
}
