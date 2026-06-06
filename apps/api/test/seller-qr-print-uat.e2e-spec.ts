import { Test, TestingModule } from '@nestjs/testing';
import { INestApplication } from '@nestjs/common';
import request from 'supertest';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { USER_RESOLVER } from '@ivs/auth-core';

describe('Seller QR Print UAT (Cross-Seller Block)', () => {
  let app: INestApplication;
  let prisma: UatPrismaService;

  const authHeaderA = { 'x-user-id': 'user_a' };
  const authHeaderB = { 'x-user-id': 'user_b' };

  beforeAll(async () => {
    process.env.ALLOW_INSECURE_AUTH_HEADERS = 'true';
    process.env.NODE_ENV = 'test';
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'uat-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';

    prisma = new UatPrismaService();
    const moduleFixture: TestingModule = await Test.createTestingModule({
      imports: [AppModule],
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(USER_RESOLVER)
      .useValue(async (uid: string) => {
        if (uid === 'user_a') return { userId: 'user_a', email: 'a@test.com', roles: ['OWNER'], sellerId: 'seller_a' };
        if (uid === 'user_b') return { userId: 'user_b', email: 'b@test.com', roles: ['OWNER'], sellerId: 'seller_b' };
        return null;
      })
      .compile();

    app = moduleFixture.createNestApplication();
    await app.init();
  });

  afterAll(async () => {
    if (app) await app.close();
  });

  beforeEach(() => {
    prisma.reset();
    prisma.seed();
  });

  it('UAT: Seller A flow and Seller B cross-access blocks', async () => {
    // Note: This UAT test expects the endpoints from main branch.
    // If running on a branch where these are not yet merged, it might fail with 404.

    // 1. Create layout for Seller A
    const layoutA = await request(app.getHttpServer())
      .post('/v1/sellers/me/qr-print-layouts')
      .set(authHeaderA)
      .send({ name: 'Layout A', layoutJson: { type: 'thermal' } })
      .expect(201);

    const layoutB = await request(app.getHttpServer())
      .post('/v1/sellers/me/qr-print-layouts')
      .set(authHeaderB)
      .send({ name: 'Layout B', layoutJson: { type: 'laser' } })
      .expect(201);

    // 2. Create print job for Seller A
    const jobA = await request(app.getHttpServer())
      .post('/v1/sellers/me/qr-batches/batch_a/print-jobs')
      .set(authHeaderA)
      .send({ layoutId: layoutA.body.id })
      .expect(201);

    // Block: Seller A cannot use Seller B layout
    await request(app.getHttpServer())
      .post('/v1/sellers/me/qr-batches/batch_a/print-jobs')
      .set(authHeaderA)
      .send({ layoutId: layoutB.body.id })
      .expect(403);

    // Block: Seller B cannot create print job from Seller A batch
    await request(app.getHttpServer())
      .post('/v1/sellers/me/qr-batches/batch_a/print-jobs')
      .set(authHeaderB)
      .send({ layoutId: layoutB.body.id })
      .expect(403);

    // 3. Download print job
    await request(app.getHttpServer())
      .get(`/v1/sellers/me/qr-print-jobs/${jobA.body.id}/download`)
      .set(authHeaderA)
      .expect(200);

    const jobAfter = prisma.data.printJob.find((j: any) => j.id === jobA.body.id);
    expect(jobAfter.downloadCount).toBe(1);
    expect(jobAfter.downloadedAt).toBeDefined();

    // Block: Seller B cannot download Seller A print job
    await request(app.getHttpServer())
      .get(`/v1/sellers/me/qr-print-jobs/${jobA.body.id}/download`)
      .set(authHeaderB)
      .expect(403);

    // 4. List print jobs
    const jobsA = await request(app.getHttpServer())
      .get('/v1/sellers/me/qr-print-jobs')
      .set(authHeaderA)
      .expect(200);
    expect(jobsA.body.some((j: any) => j.id === jobA.body.id)).toBe(true);
    expect(jobsA.body.every((j: any) => j.sellerId === 'seller_a')).toBe(true);
  });
});

class UatPrismaService {
  data: any = {};
  private seq = 0;

  constructor() { this.reset(); }

  reset() {
    this.data = {
      seller: [],
      qrBatch: [],
      qrCode: [],
      sellerPrintLayout: [],
      printJob: [],
      product: [],
    };
  }

  seed() {
    this.create('seller', { id: 'seller_a', ownerUserId: 'user_a', code: 'a', status: 'ACTIVE' });
    this.create('seller', { id: 'seller_b', ownerUserId: 'user_b', code: 'b', status: 'ACTIVE' });
    this.create('qrBatch', { id: 'batch_a', sellerId: 'seller_a', productId: 'p1', quantity: 2 });
    this.create('qrCode', { id: 'q1', batchId: 'batch_a', sellerId: 'seller_a', publicCode: 'pa1', serialNo: 's1' });
    this.create('qrCode', { id: 'q2', batchId: 'batch_a', sellerId: 'seller_a', publicCode: 'pa2', serialNo: 's2' });
  }

  seller = this.model('seller');
  qrBatch = this.model('qrBatch');
  qrCode = this.model('qrCode');
  sellerPrintLayout = this.model('sellerPrintLayout');
  printJob = this.model('printJob');
  product = this.model('product');

  private model(name: string) {
    return {
      findUnique: async (args: any) => this.data[name].find((r: any) => matchesWhere(r, args.where)) || null,
      findFirst: async (args: any) => this.data[name].find((r: any) => matchesWhere(r, args.where)) || null,
      findMany: async (args: any = {}) => this.data[name].filter((r: any) => matchesWhere(r, args.where)),
      count: async (args: any = {}) => this.data[name].filter((r: any) => matchesWhere(r, args.where)).length,
      create: async (args: any) => this.create(name, args.data),
      update: async (args: any) => {
        const r = this.data[name].find((r: any) => matchesWhere(r, args.where));
        if (args.data.downloadCount?.increment) r.downloadCount += args.data.downloadCount.increment;
        if (args.data.downloadedAt) r.downloadedAt = args.data.downloadedAt;
        return r;
      }
    };
  }

  private create(name: string, data: any) {
    const r = { id: data.id || `${name}_${++this.seq}`, ...data, createdAt: new Date() };
    if (name === 'printJob') r.downloadCount = 0;
    this.data[name].push(r);
    return r;
  }
}

function matchesWhere(row: any, where: any): boolean {
  if (!where) return true;
  return Object.entries(where).every(([k, v]) => {
    if (v && typeof v === 'object' && 'notIn' in v) {
      return !(v as any).notIn.includes(row[k]);
    }
    return row[k] === v;
  });
}
