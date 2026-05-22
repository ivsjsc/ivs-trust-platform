import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { QrCoreService } from '@ivs/qr-core';
import { AppModule } from '../src/app.module';
import { QR_CORE_SERVICE } from '../src/modules/qr-core/qr-core.tokens';

describe('GET /v1/verify/:code', () => {
  let app: INestApplication;
  let qrCoreService: QrCoreService;

  beforeAll(async () => {
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'e2e-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';
    process.env.QR_HMAC_ALGORITHM = 'HMAC-SHA256';
    process.env.USE_IN_MEMORY_REPOSITORIES = 'true';
    process.env.SKIP_PRISMA_CONNECT = 'true';
    process.env.RATE_LIMIT_DISABLED = 'true';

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

  it('returns a safe GENUINE response for an activated signed QR token', async () => {
    const qrCode = await qrCoreService.createQrCode({
      productId: 'product_1',
      skuId: 'sku_1',
      batchId: 'batch_1',
      serialNo: 'serial_1',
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

    const response = await request(app.getHttpServer()).get(`/v1/verify/${qrCode.qrToken}`).expect(200);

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

  it('returns INVALID for malformed QR tokens', async () => {
    const response = await request(app.getHttpServer()).get('/v1/verify/not-a-valid-token').expect(200);

    expect(response.body.result).toBe('INVALID');
    expect(response.body.warningMessage).toBeDefined();
    expect(response.body.supportAction).toBeDefined();
  });
});
