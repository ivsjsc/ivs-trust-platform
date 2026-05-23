import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import type { AuditLogger } from '@ivs/audit-core';
import { InMemoryQrRepository, QrCoreService } from '@ivs/qr-core';
import { AppModule } from '../src/app.module';
import { AntiCloneRedisClient, AntiCloneScanCounterService } from '../src/modules/scan/anti-clone-scan-counter.service';
import { InMemoryScanLogRepository, SCAN_LOG_REPOSITORY } from '../src/modules/scan/scan.repository';
import { AUDIT_LOGGER, QR_CORE_SERVICE, QR_REPOSITORY } from '../src/modules/qr-core/qr-core.tokens';

describe('GET /v1/verify/:code', () => {
  let app: INestApplication;
  let qrCoreService: QrCoreService;
  let scanRepository: InMemoryScanLogRepository;
  let qrRepository: InMemoryQrRepository;
  let auditLogger: AuditLogger & { all(): readonly { action: string; after?: Record<string, unknown> }[] };
  let sequence = 0;

  beforeAll(async () => {
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'e2e-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';
    process.env.QR_HMAC_ALGORITHM = 'HMAC-SHA256';
    process.env.USE_IN_MEMORY_REPOSITORIES = 'true';
    process.env.SKIP_PRISMA_CONNECT = 'true';
    process.env.RATE_LIMIT_DISABLED = 'true';
    process.env.REDIS_URL = '';
    process.env.ANTI_CLONE_MAX_SCANS_PER_WINDOW = '3';
    process.env.ANTI_CLONE_WINDOW_SECONDS = '60';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule]
    })
      .overrideProvider(AntiCloneScanCounterService)
      .useValue(new AntiCloneScanCounterService(new InMemoryAntiCloneRedis()))
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
    qrCoreService = app.get<QrCoreService>(QR_CORE_SERVICE);
    scanRepository = app.get<InMemoryScanLogRepository>(SCAN_LOG_REPOSITORY);
    qrRepository = app.get<InMemoryQrRepository>(QR_REPOSITORY);
    auditLogger = app.get(AUDIT_LOGGER);
  });

  afterAll(async () => {
    await app.close();
  });

  it('returns a safe GENUINE response for an activated public code', async () => {
    const qrCode = await createActivatedQrCode('genuine');

    const response = await request(app.getHttpServer()).get(`/v1/verify/${qrCode.publicCode}`).expect(200);

    expect(response.body).toEqual({
      result: 'GENUINE',
      productSummary: {
        name: 'Demo Product',
        brand: 'Demo Brand',
        skuCode: 'SKU-1'
      },
      sellerSummary: {
        displayName: 'Demo Seller',
        verified: true
      },
      warningMessage: null,
      supportAction: null
    });
    expectNoInternalFields(response.body);
  });

  it('returns INVALID for unknown public codes', async () => {
    const response = await request(app.getHttpServer()).get('/v1/verify/not-a-known-public-code').expect(200);

    expect(response.body.result).toBe('INVALID');
    expect(response.body.warningMessage).toBe('QR code cannot be verified.');
    expect(response.body.supportAction).toBeDefined();
    expectNoInternalFields(response.body);
  });

  it('returns VOIDED for voided QR codes', async () => {
    const qrCode = await createActivatedQrCode('voided');
    await qrCoreService.voidQrCode(qrCode.publicCode, 'admin_1');

    const response = await request(app.getHttpServer()).get(`/v1/verify/${qrCode.publicCode}`).expect(200);

    expect(response.body.result).toBe('VOIDED');
    expectNoInternalFields(response.body);
  });

  it('returns EXPIRED for expired QR codes', async () => {
    const qrCode = await qrCoreService.createQrCode({
      productId: 'product_expired',
      skuId: 'sku_expired',
      batchId: 'batch_expired',
      serialNo: nextSerial('expired'),
      sellerId: 'seller_1',
      createdTimestamp: '2026-01-01T00:00:00.000Z',
      expiresAt: new Date('2026-01-02T00:00:00.000Z'),
      productSummary: {
        productId: 'product_expired',
        skuId: 'sku_expired',
        batchId: 'batch_expired',
        serialNo: 'serial_expired',
        name: 'Demo Product',
        skuCode: 'SKU-1'
      },
      sellerSummary: {
        sellerId: 'seller_1',
        displayName: 'Demo Seller',
        verified: true
      }
    });

    const response = await request(app.getHttpServer()).get(`/v1/verify/${qrCode.publicCode}`).expect(200);

    expect(response.body.result).toBe('EXPIRED');
    expectNoInternalFields(response.body);
  });

  it('marks a frequently scanned QR code as SUSPECT once without duplicate risk, status, or audit logs', async () => {
    const qrCode = await createActivatedQrCode('suspect');
    let response: request.Response | undefined;

    for (let scan = 0; scan < 4; scan += 1) {
      response = await request(app.getHttpServer()).get(`/v1/verify/${qrCode.publicCode}`).expect(200);
    }

    expect(response?.body.result).toBe('SUSPECT');
    const followUp = await request(app.getHttpServer()).get(`/v1/verify/${qrCode.publicCode}`).expect(200);
    expect(followUp.body.result).toBe('SUSPECT');
    expect(followUp.body.result).not.toBe('VOIDED');
    expect(scanRepository.allRiskEvents().filter((event) => event.ruleCode === 'SCAN_FREQUENCY_ANOMALY')).toHaveLength(1);
    expect(qrRepository.allStatusLogs().filter((log) => log.qrCodeId === qrCode.id && log.toStatus === 'SUSPECT')).toHaveLength(1);
    expect(
      auditLogger.all().filter((entry) => entry.action === 'QR_STATUS_CHANGED' && entry.after?.status === 'SUSPECT')
    ).toHaveLength(1);
    expectNoInternalFields(followUp.body);
  });

  async function createActivatedQrCode(label: string) {
    const serialNo = nextSerial(label);
    const qrCode = await qrCoreService.createQrCode({
      productId: 'product_1',
      skuId: 'sku_1',
      batchId: 'batch_1',
      serialNo,
      sellerId: 'seller_1',
      createdTimestamp: '2026-01-01T00:00:00.000Z',
      productSummary: {
        productId: 'product_1',
        skuId: 'sku_1',
        batchId: 'batch_1',
        serialNo: 'serial_1',
        name: 'Demo Product',
        brand: 'Demo Brand',
        skuCode: 'SKU-1'
      },
      sellerSummary: {
        sellerId: 'seller_1',
        displayName: 'Demo Seller',
        verified: true
      }
    });
    await qrCoreService.markPendingPrint(qrCode.publicCode, 'admin_1');
    await qrCoreService.markPrinted(qrCode.publicCode, 'admin_1');
    await qrCoreService.activateQrCode(qrCode.publicCode, 'admin_1');
    return qrCode;
  }

  function nextSerial(label: string): string {
    sequence += 1;
    return `serial_${label}_${sequence}`;
  }
});

class InMemoryAntiCloneRedis implements AntiCloneRedisClient {
  private readonly values = new Map<string, number>();
  private readonly locks = new Set<string>();

  async incr(key: string): Promise<number> {
    const next = (this.values.get(key) ?? 0) + 1;
    this.values.set(key, next);
    return next;
  }

  async expire(_key: string, _seconds: number): Promise<number> {
    void _key;
    void _seconds;
    return 1;
  }

  async set(key: string, _value: string, _expiryMode: 'EX', _seconds: number, _condition: 'NX'): Promise<'OK' | null> {
    void _value;
    void _expiryMode;
    void _seconds;
    void _condition;

    if (this.locks.has(key)) {
      return null;
    }

    this.locks.add(key);
    return 'OK';
  }
}

function expectNoInternalFields(value: unknown): void {
  const forbiddenKeys = new Set(['id', 'productId', 'sellerId', 'productHash', 'signature', 'hmacKid', 'qrToken']);

  for (const key of collectKeys(value)) {
    expect(forbiddenKeys.has(key)).toBe(false);
  }
}

function collectKeys(value: unknown): string[] {
  if (!value || typeof value !== 'object') {
    return [];
  }

  if (Array.isArray(value)) {
    return value.flatMap(collectKeys);
  }

  return Object.entries(value as Record<string, unknown>).flatMap(([key, nested]) => [key, ...collectKeys(nested)]);
}
