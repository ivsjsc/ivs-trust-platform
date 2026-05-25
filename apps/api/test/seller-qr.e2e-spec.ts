import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { USER_RESOLVER } from '@ivs/auth-core';
import { PrintBatchStatus, QrStatus } from '@ivs/shared-types';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { QR_CORE_SERVICE } from '../src/modules/qr-core/qr-core.tokens';

describe('Seller QR APIs', () => {
  let app: INestApplication;
  let prisma: SellerQrPrismaService;
  let qrCore: SellerQrCoreMock;

  const sellerHeaders = { 'x-user-id': 'seller_user' };
  const otherSellerHeaders = { 'x-user-id': 'seller_other' };
  const adminHeaders = { 'x-user-id': 'admin_user' };

  beforeAll(async () => {
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'seller-qr-e2e-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';
    process.env.QR_HMAC_ALGORITHM = 'HMAC-SHA256';
    process.env.USE_IN_MEMORY_REPOSITORIES = 'true';
    process.env.SKIP_PRISMA_CONNECT = 'true';
    process.env.RATE_LIMIT_DISABLED = 'true';
    process.env.REDIS_URL = '';
    process.env.ALLOW_INSECURE_AUTH_HEADERS = 'true';
    process.env.NODE_ENV = 'test';

    prisma = new SellerQrPrismaService();
    qrCore = new SellerQrCoreMock();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(QR_CORE_SERVICE)
      .useValue(qrCore)
      .overrideProvider(USER_RESOLVER)
      .useValue(async (uid: string) => {
        if (uid === 'seller_user') {
          return { userId: 'seller_user', email: 'seller@test.com', roles: ['SELLER'], sellerId: 'seller_1' };
        }
        if (uid === 'seller_other') {
          return { userId: 'seller_other', email: 'other@test.com', roles: ['SELLER'], sellerId: 'seller_2' };
        }
        if (uid === 'admin_user') {
          return { userId: 'admin_user', email: 'admin@test.com', roles: ['ADMIN'], sellerId: undefined };
        }
        return null;
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    delete process.env.ALLOW_INSECURE_AUTH_HEADERS;
    await app.close();
  });

  beforeEach(() => {
    prisma.reset();
    qrCore.reset();
  });

  it('allows SELLER to read and patch only their printer profile', async () => {
    await request(app.getHttpServer()).get('/v1/sellers/me/printer-profile').set(sellerHeaders).expect(200).expect({
      sellerId: 'seller_1',
      displayName: 'Seller One',
      printerConfig: null,
    });

    const patched = await request(app.getHttpServer())
      .patch('/v1/sellers/me/printer-profile')
      .set(sellerHeaders)
      .send({
        printerModel: 'g500',
        connectionType: 'lan',
        ipAddress: '192.168.1.100',
        dpi: 203,
        labelWidth: 50,
        labelHeight: 30,
      })
      .expect(200);

    expect(patched.body).toMatchObject({
      sellerId: 'seller_1',
      displayName: 'Seller One',
      printerConfig: {
        printerModel: 'g500',
        connectionType: 'lan',
        ipAddress: '192.168.1.100',
        dpi: 203,
        labelWidth: 50,
        labelHeight: 30,
      },
    });
    expect(prisma.data.seller.find((seller) => seller.id === 'seller_2')?.metadata).toEqual({ existing: true });
  });

  it('rejects printer profile patch without auth, non-seller context, and invalid payload', async () => {
    await request(app.getHttpServer()).patch('/v1/sellers/me/printer-profile').send({ printerModel: 'g500' }).expect(401);

    await request(app.getHttpServer())
      .patch('/v1/sellers/me/printer-profile')
      .set(adminHeaders)
      .send({ printerModel: 'g500' })
      .expect(403);

    await request(app.getHttpServer())
      .patch('/v1/sellers/me/printer-profile')
      .set(sellerHeaders)
      .send({ printerModel: '' })
      .expect(400);

    await request(app.getHttpServer())
      .patch('/v1/sellers/me/printer-profile')
      .set(sellerHeaders)
      .send('invalid')
      .expect(400);
  });

  it('enforces auth and role boundaries for admin and seller dashboards', async () => {
    await request(app.getHttpServer()).get('/v1/admin/qr/dashboard').expect(401);
    await request(app.getHttpServer()).get('/v1/admin/qr/dashboard').set(sellerHeaders).expect(403);
    await request(app.getHttpServer()).get('/v1/admin/qr/dashboard').set(adminHeaders).expect(200);

    const sellerDashboard = await request(app.getHttpServer())
      .get('/v1/sellers/me/dashboard')
      .set(sellerHeaders)
      .expect(200);

    expect(sellerDashboard.body).toMatchObject({
      sellerId: 'seller_1',
      totalProducts: 1,
      totalQrBatches: 1,
      totalQrCodes: 2,
    });
  });

  it('returns print artifacts for owned batches and blocks another seller batch', async () => {
    const html = await request(app.getHttpServer())
      .get('/v1/sellers/me/qr-batches/batch_1/print-file?format=html')
      .set(sellerHeaders)
      .expect(200);

    expect(html.body).toMatchObject({
      batchId: 'batch_1',
      format: 'html',
      contentType: 'text/html; charset=utf-8',
      fileName: 'ivs-qr-batch-batch_1.html',
    });
    expect(html.body.artifact.content).toContain('QRVerified by IVS');
    expect(html.body.qrCodes).toHaveLength(2);
    expectNoSecretFields(html.body);

    const zpl = await request(app.getHttpServer())
      .get('/v1/sellers/me/qr-batches/batch_1/print-file?format=zpl')
      .set(sellerHeaders)
      .expect(200);
    expect(zpl.body.artifact.content).toContain('^BQN');

    await request(app.getHttpServer())
      .get('/v1/sellers/me/qr-batches/batch_2/print-file?format=zpl')
      .set(sellerHeaders)
      .expect(403);

    await request(app.getHttpServer())
      .get('/v1/sellers/me/qr-batches/batch_1/print-file?format=zip')
      .set(sellerHeaders)
      .expect(400);

    await request(app.getHttpServer())
      .get('/v1/sellers/me/qr-batches/batch_1/print-file?format=json')
      .set(otherSellerHeaders)
      .expect(403);
  });
});

class SellerQrCoreMock {
  batches: Array<{
    id: string;
    sellerId: string;
    productId: string;
    skuId?: string;
    quantity: number;
    status: PrintBatchStatus;
    createdAt: Date;
  }> = [];

  qrCodes: Array<{
    id: string;
    batchId: string;
    publicCode: string;
    status: QrStatus;
    serialNo: string;
  }> = [];

  reset() {
    this.batches = [
      {
        id: 'batch_1',
        sellerId: 'seller_1',
        productId: 'product_1',
        skuId: 'sku_1',
        quantity: 2,
        status: PrintBatchStatus.CREATED,
        createdAt: new Date('2026-05-25T00:00:00.000Z'),
      },
      {
        id: 'batch_2',
        sellerId: 'seller_2',
        productId: 'product_2',
        skuId: 'sku_2',
        quantity: 1,
        status: PrintBatchStatus.CREATED,
        createdAt: new Date('2026-05-25T00:00:00.000Z'),
      },
    ];
    this.qrCodes = [
      { id: 'qr_1', batchId: 'batch_1', publicCode: 'public_1', status: QrStatus.CREATED, serialNo: 'serial_1' },
      { id: 'qr_2', batchId: 'batch_1', publicCode: 'public_2', status: QrStatus.CREATED, serialNo: 'serial_2' },
      { id: 'qr_3', batchId: 'batch_2', publicCode: 'public_3', status: QrStatus.CREATED, serialNo: 'serial_3' },
    ];
  }

  async getBatch(id: string) {
    return this.batches.find((batch) => batch.id === id);
  }

  async getCodesByBatchId(batchId: string) {
    return this.qrCodes.filter((qr) => qr.batchId === batchId);
  }
}

class SellerQrPrismaService {
  data: Record<string, any[]> = {};

  constructor() {
    this.reset();
  }

  seller = this.model('seller');
  product = this.model('product');
  qrBatch = this.model('qrBatch');
  qrCode = this.model('qrCode');
  scanLog = this.model('scanLog');
  scanRiskEvent = this.model('scanRiskEvent');

  reset() {
    this.data = {
      seller: [
        { id: 'seller_1', ownerUserId: 'seller_user', code: 'seller-one', displayName: 'Seller One', status: 'ACTIVE', metadata: null, createdAt: new Date('2026-05-25T00:00:00.000Z') },
        { id: 'seller_2', ownerUserId: 'seller_other', code: 'seller-two', displayName: 'Seller Two', status: 'ACTIVE', metadata: { existing: true }, createdAt: new Date('2026-05-25T00:00:00.000Z') },
      ],
      product: [
        { id: 'product_1', sellerId: 'seller_1', status: 'APPROVED', createdAt: new Date('2026-05-25T00:00:00.000Z') },
        { id: 'product_2', sellerId: 'seller_2', status: 'APPROVED', createdAt: new Date('2026-05-25T00:00:00.000Z') },
      ],
      qrBatch: [
        { id: 'batch_1', sellerId: 'seller_1', productId: 'product_1', skuId: 'sku_1', quantity: 2, status: PrintBatchStatus.CREATED, createdAt: new Date('2026-05-25T00:00:00.000Z') },
        { id: 'batch_2', sellerId: 'seller_2', productId: 'product_2', skuId: 'sku_2', quantity: 1, status: PrintBatchStatus.CREATED, createdAt: new Date('2026-05-25T00:00:00.000Z') },
      ],
      qrCode: [
        { id: 'qr_1', batchId: 'batch_1', sellerId: 'seller_1', publicCode: 'public_1', serialNo: 'serial_1', status: QrStatus.CREATED, createdAt: new Date('2026-05-25T00:00:00.000Z') },
        { id: 'qr_2', batchId: 'batch_1', sellerId: 'seller_1', publicCode: 'public_2', serialNo: 'serial_2', status: QrStatus.CREATED, createdAt: new Date('2026-05-25T00:00:00.000Z') },
        { id: 'qr_3', batchId: 'batch_2', sellerId: 'seller_2', publicCode: 'public_3', serialNo: 'serial_3', status: QrStatus.CREATED, createdAt: new Date('2026-05-25T00:00:00.000Z') },
      ],
      scanLog: [],
      scanRiskEvent: [],
    };
  }

  private model(name: string) {
    return {
      findUnique: async (args: any) => this.select(this.findRows(name, args)[0] ?? null, args.select),
      findFirst: async (args: any) => this.select(this.findRows(name, args)[0] ?? null, args.select),
      findMany: async (args: any = {}) => this.findRows(name, args).map((row) => this.select(row, args.select)),
      count: async (args: any = {}) => this.findRows(name, args).length,
      update: async (args: any) => this.select(this.updateRow(name, args.where, args.data), args.select),
    };
  }

  private findRows(name: string, args: any = {}) {
    let rows = this.data[name].filter((row) => matchesWhere(row, args.where));

    if (args.orderBy) {
      const [[field, direction]] = Object.entries(args.orderBy);
      rows = [...rows].sort((left, right) => compareValues(left[field], right[field], direction));
    }

    if (args.skip) {
      rows = rows.slice(args.skip);
    }

    if (args.take !== undefined) {
      rows = rows.slice(0, args.take);
    }

    return rows;
  }

  private updateRow(name: string, where: any, data: any) {
    const row = this.data[name].find((item) => matchesWhere(item, where));
    if (!row) {
      throw new Error(`${name} not found`);
    }

    Object.assign(row, cleanUndefined(data), { updatedAt: new Date('2026-05-25T00:00:00.000Z') });
    return row;
  }

  private select(row: any, select?: Record<string, boolean>) {
    if (!row || !select) {
      return row;
    }

    return Object.entries(select).reduce<Record<string, unknown>>((selected, [key, include]) => {
      if (include) {
        selected[key] = row[key];
      }
      return selected;
    }, {});
  }
}

function matchesWhere(row: any, where: any): boolean {
  if (!where) {
    return true;
  }

  return Object.entries(where).every(([key, expected]) => {
    const actual = row[key];

    if (expected && typeof expected === 'object' && 'in' in (expected as Record<string, unknown>)) {
      return (expected as { in: unknown[] }).in.includes(actual);
    }

    return actual === expected;
  });
}

function compareValues(left: any, right: any, direction: unknown): number {
  const leftValue = left instanceof Date ? left.getTime() : left;
  const rightValue = right instanceof Date ? right.getTime() : right;
  const result = leftValue > rightValue ? 1 : leftValue < rightValue ? -1 : 0;
  return direction === 'desc' ? -result : result;
}

function cleanUndefined(data: Record<string, unknown>) {
  return Object.entries(data).reduce<Record<string, unknown>>((cleaned, [key, value]) => {
    if (value !== undefined) {
      cleaned[key] = value;
    }
    return cleaned;
  }, {});
}

function expectNoSecretFields(value: unknown): void {
  const forbiddenKeys = new Set(['qrToken', 'qrTokenHash', 'signature', 'hmacKid', 'productHash']);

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
