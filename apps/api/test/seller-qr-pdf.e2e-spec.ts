import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { USER_RESOLVER } from '@ivs/auth-core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { QR_CORE_SERVICE } from '../src/modules/qr-core/qr-core.tokens';
import { PdfGeneratorService } from '../src/modules/sellers/services/pdf-generator.service';

describe('Seller QR PDF Export E2E', () => {
  let app: INestApplication;
  let prisma: any;
  let qrCore: any;
  let pdfGenerator: any;

  const sellerHeaders = { 'x-user-id': 'seller_user' };
  const otherSellerHeaders = { 'x-user-id': 'other_seller' };

  beforeAll(async () => {
    process.env.ALLOW_INSECURE_AUTH_HEADERS = 'true';
    process.env.NODE_ENV = 'test';
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'test-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';

    prisma = {
      seller: {
        findUnique: jest.fn().mockImplementation(({ where }) => {
          if (where.id === 'seller_1') return { id: 'seller_1', status: 'ACTIVE', displayName: 'Seller 1' };
          if (where.id === 'seller_inactive') return { id: 'seller_inactive', status: 'PENDING' };
          return null;
        }),
      },
      product: {
        findUnique: jest.fn().mockResolvedValue({ id: 'p1', name: 'Test Product' }),
      },
    };

    qrCore = {
      getBatch: jest.fn().mockImplementation((id) => {
        if (id === 'batch_1') return { id: 'batch_1', sellerId: 'seller_1', productId: 'p1' };
        if (id === 'batch_other') return { id: 'batch_other', sellerId: 'seller_2', productId: 'p1' };
        return null;
      }),
      getCodesByBatchId: jest.fn().mockImplementation((id) => {
        if (id === 'batch_1') return [{ publicCode: 'pc1', serialNo: 'sn1' }];
        return [];
      }),
    };

    pdfGenerator = {
      generatePdf: jest.fn().mockResolvedValue(Buffer.from('%PDF-test-content')),
    };

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(QR_CORE_SERVICE)
      .useValue(qrCore)
      .overrideProvider(PdfGeneratorService)
      .useValue(pdfGenerator)
      .overrideProvider(USER_RESOLVER)
      .useValue(async (uid: string) => {
        if (uid === 'seller_user') return { userId: 'u1', sellerId: 'seller_1', roles: ['SELLER'] };
        if (uid === 'other_seller') return { userId: 'u2', sellerId: 'seller_2', roles: ['SELLER'] };
        if (uid === 'inactive_seller') return { userId: 'u3', sellerId: 'seller_inactive', roles: ['SELLER'] };
        return null;
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  it('POST /v1/sellers/me/qr-batches/:id/print-jobs - should return PDF for valid owner', async () => {
    const res = await request(app.getHttpServer())
      .post('/v1/sellers/me/qr-batches/batch_1/print-jobs')
      .set(sellerHeaders)
      .send({ preset: 'A4' })
      .expect(201);

    expect(res.header['content-type']).toBe('application/pdf');
    expect(res.header['content-disposition']).toContain('attachment; filename="qrverified-batch_1-A4-');
    expect(res.body).toEqual(expect.any(Buffer));
    expect(pdfGenerator.generatePdf).toHaveBeenCalled();
  });

  it('should block PDF export for inactive seller', async () => {
    await request(app.getHttpServer())
      .post('/v1/sellers/me/qr-batches/batch_1/print-jobs')
      .set({ 'x-user-id': 'inactive_seller' })
      .send({ preset: 'A4' })
      .expect(403);
  });

  it('should block PDF export for non-owned batch', async () => {
    await request(app.getHttpServer())
      .post('/v1/sellers/me/qr-batches/batch_other/print-jobs')
      .set(sellerHeaders)
      .send({ preset: 'A4' })
      .expect(403);
  });

  it('should block unsupported preset', async () => {
    await request(app.getHttpServer())
      .post('/v1/sellers/me/qr-batches/batch_1/print-jobs')
      .set(sellerHeaders)
      .send({ preset: 'A3' })
      .expect(400);
  });
});
