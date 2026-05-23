import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { QrCoreService } from '@ivs/qr-core';
import { AppModule } from '../src/app.module';
import { QR_CORE_SERVICE } from '../src/modules/qr-core/qr-core.tokens';

describe('GET /v1/verify/:code', () => {
  let app: INestApplication;
  let qrCoreService: QrCoreService;
  let sequence = 0;

  beforeAll(async () => {
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'e2e-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';
    process.env.QR_HMAC_ALGORITHM = 'HMAC-SHA256';
    process.env.USE_IN_MEMORY_REPOSITORIES = 'true';
    process.env.SKIP_PRISMA_CONNECT = 'true';
    process.env.RATE_LIMIT_DISABLED = 'true';
    process.env.SCAN_FREQUENCY_MAX_SCANS = '3';
    process.env.SCAN_FREQUENCY_WINDOW_SECONDS = '60';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule]
    }).compile();

    app = moduleRef.createNestApplication();
    await app.init();
    qrCoreService = app.get<QrCoreService>(QR_CORE_SERVICE);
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
        productId: 'product_1',
        skuId: 'sku_1',
        batchId: 'batch_1',
        serialNo: 'serial_1',
        name: 'Demo Product',
        skuCode: 'SKU-1'
      },
      sellerSummary: {
        sellerId: 'seller_1',
        displayName: 'Demo Seller',
        verified: true
      }
    });
    expect(response.body.signature).toBeUndefined();
    expect(response.body.productHash).toBeUndefined();
  });

  it('returns INVALID for unknown public codes', async () => {
    const response = await request(app.getHttpServer()).get('/v1/verify/not-a-known-public-code').expect(200);

    expect(response.body.result).toBe('INVALID');
    expect(response.body.warningMessage).toBeDefined();
    expect(response.body.supportAction).toBeDefined();
  });

  it('returns VOIDED for voided QR codes', async () => {
    const qrCode = await createActivatedQrCode('voided');
    await qrCoreService.voidQrCode(qrCode.publicCode, 'admin_1');

    const response = await request(app.getHttpServer()).get(`/v1/verify/${qrCode.publicCode}`).expect(200);

    expect(response.body.result).toBe('VOIDED');
    expect(response.body.productHash).toBeUndefined();
    expect(response.body.signature).toBeUndefined();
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
    expect(response.body.productHash).toBeUndefined();
    expect(response.body.signature).toBeUndefined();
  });

  it('marks a frequently scanned QR code as SUSPECT without voiding it', async () => {
    const qrCode = await createActivatedQrCode('suspect');
    let response: request.Response | undefined;

    for (let scan = 0; scan < 4; scan += 1) {
      response = await request(app.getHttpServer()).get(`/v1/verify/${qrCode.publicCode}`).expect(200);
    }

    expect(response?.body.result).toBe('SUSPECT');
    const followUp = await request(app.getHttpServer()).get(`/v1/verify/${qrCode.publicCode}`).expect(200);
    expect(followUp.body.result).toBe('SUSPECT');
    expect(followUp.body.result).not.toBe('VOIDED');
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
