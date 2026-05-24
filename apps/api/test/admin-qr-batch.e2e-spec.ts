import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { USER_RESOLVER } from '@ivs/auth-core';
import { AppModule } from '../src/app.module';

describe('Admin QR batch endpoints', () => {
  let app: INestApplication;

  beforeAll(async () => {
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'admin-e2e-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';
    process.env.QR_HMAC_ALGORITHM = 'HMAC-SHA256';
    process.env.USE_IN_MEMORY_REPOSITORIES = 'true';
    process.env.SKIP_PRISMA_CONNECT = 'true';
    process.env.RATE_LIMIT_DISABLED = 'true';
    process.env.REDIS_URL = '';
    process.env.ALLOW_INSECURE_AUTH_HEADERS = 'true';
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule]
    })
      .overrideProvider(USER_RESOLVER)
      .useValue(async (uid: string) => {
        if (uid === 'admin_1') {
          return { userId: 'admin_1', email: 'admin@test.com', roles: ['OWNER', 'ADMIN'], sellerId: undefined };
        }
        return null;
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    await app.close();
  });

  it('blocks admin QR batch endpoints without auth', async () => {
    await request(app.getHttpServer()).post('/v1/admin/qr-batches').send({}).expect(401);
  });

  it('runs the admin batch lifecycle happy path without returning QR secrets', async () => {
    const adminHeaders = {
      'x-user-id': 'admin_1'
    };
    const created = await request(app.getHttpServer())
      .post('/v1/admin/qr-batches')
      .set(adminHeaders)
      .send({
        sellerId: 'seller_admin_1',
        productId: 'product_admin_1',
        skuId: 'sku_admin_1',
        quantity: 2
      })
      .expect(201);

    expect(created.body.status).toBe('CREATED');

    const generated = await request(app.getHttpServer())
      .post(`/v1/admin/qr-batches/${created.body.id}/generate`)
      .set(adminHeaders)
      .send({
        productBatchId: 'product_batch_admin_1',
        serialNos: ['serial_admin_1', 'serial_admin_2'],
        productSummary: {
          name: 'Admin Demo Product',
          brand: 'Admin Brand',
          skuCode: 'ADM-1',
          batchCode: 'BATCH-ADM-1'
        },
        sellerSummary: {
          displayName: 'Admin Demo Seller',
          verified: true
        }
      })
      .expect(201);

    expect(generated.body.generatedCount).toBe(2);
    expectNoSecretFields(generated.body);

    await request(app.getHttpServer())
      .post(`/v1/admin/qr-batches/${created.body.id}/pending-print`)
      .set(adminHeaders)
      .expect(201);
    await request(app.getHttpServer())
      .post(`/v1/admin/qr-batches/${created.body.id}/printed`)
      .set(adminHeaders)
      .expect(201);
    await request(app.getHttpServer())
      .post(`/v1/admin/qr-batches/${created.body.id}/activate`)
      .set(adminHeaders)
      .expect(201);

    const batch = await request(app.getHttpServer())
      .get(`/v1/admin/qr-batches/${created.body.id}`)
      .set(adminHeaders)
      .expect(200);

    expect(batch.body.qrCodes).toHaveLength(2);
    expect(batch.body.qrCodes.map((code: { status: string }) => code.status)).toEqual(['ACTIVATED', 'ACTIVATED']);
    expectNoSecretFields(batch.body);

    const qrCode = await request(app.getHttpServer())
      .get(`/v1/admin/qr-codes/${generated.body.qrCodes[0].publicCode}`)
      .set(adminHeaders)
      .expect(200);

    expect(qrCode.body.status).toBe('ACTIVATED');
    expectNoSecretFields(qrCode.body);
  });
});

function expectNoSecretFields(value: unknown): void {
  const forbiddenKeys = new Set(['qrToken', 'productHash', 'signature', 'hmacKid']);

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
