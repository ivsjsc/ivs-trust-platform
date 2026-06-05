import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import { createHmac } from 'crypto';
import request from 'supertest';
import { USER_RESOLVER } from '@ivs/auth-core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

const describeIfDb = process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('skip') ? describe : describe.skip;

describeIfDb('VNPT eKYC integration', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const originalFetch = global.fetch;

  beforeAll(async () => {
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'vnpt-e2e-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';
    process.env.QR_HMAC_ALGORITHM = 'HMAC-SHA256';
    process.env.USE_IN_MEMORY_REPOSITORIES = 'false';
    process.env.SKIP_PRISMA_CONNECT = 'true';
    process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://skip:skip@localhost:5432/skip';
    process.env.RATE_LIMIT_DISABLED = 'true';
    process.env.REDIS_URL = '';
    process.env.ALLOW_INSECURE_AUTH_HEADERS = 'true';
    process.env.NODE_ENV = 'test';
    process.env.VNPT_EKYC_ENABLED = 'true';
    process.env.VNPT_EKYC_API_BASE_URL = 'https://api.idg.vnpt.vn';
    process.env.VNPT_EKYC_TOKEN_ID = 'vnpt-token-id';
    process.env.VNPT_EKYC_TOKEN_KEY = 'vnpt-token-key';
    process.env.VNPT_EKYC_ACCESS_TOKEN = 'vnpt-access-token';
    process.env.VNPT_EKYC_CALLBACK_URL = 'https://api.example.test/v1/webhooks/vnpt/ekyc';
    process.env.VNPT_EKYC_RETURN_URL = 'https://app.example.test/seller/kyc/return';
    process.env.VNPT_EKYC_WEBHOOK_SECRET = 'vnpt-webhook-secret';

    global.fetch = jest.fn();

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule]
    })
      .overrideProvider(USER_RESOLVER)
      .useValue(async (uid: string) => {
        if (uid === 'admin_vnpt') {
          return { userId: 'admin_vnpt', email: 'admin-vnpt@test.com', roles: ['OWNER'], sellerId: undefined };
        }
        if (uid.startsWith('seller_user_vnpt')) {
          return { userId: uid, email: `${uid}@test.com`, roles: ['SELLER'], sellerId: undefined };
        }
        return null;
      })
      .compile();

    app = moduleRef.createNestApplication();
    await app.init();
    prisma = app.get(PrismaService);
    await cleanDatabase();
  });

  afterAll(async () => {
    await cleanDatabase();
    await app.close();
    global.fetch = originalFetch;
    delete process.env.VNPT_EKYC_ENABLED;
    delete process.env.VNPT_EKYC_AUTH_MODE;
    delete process.env.VNPT_EKYC_API_BASE_URL;
    delete process.env.VNPT_EKYC_TOKEN_ID;
    delete process.env.VNPT_EKYC_TOKEN_KEY;
    delete process.env.VNPT_EKYC_ACCESS_TOKEN;
    delete process.env.VNPT_EKYC_CALLBACK_URL;
    delete process.env.VNPT_EKYC_RETURN_URL;
    delete process.env.VNPT_EKYC_WEBHOOK_SECRET;
  });

  it('creates a VNPT session server-side without exposing VNPT secrets', async () => {
    const seller = await registerSeller('seller-vnpt-session', 'seller_user_vnpt_session');
    const headers = { 'x-user-id': 'seller_user_vnpt_session', 'x-seller-id': seller.id };

    const response = await request(app.getHttpServer())
      .post('/v1/sellers/me/kyc/vnpt/session')
      .set(headers)
      .send({})
      .expect(201);

    expect(response.body).toMatchObject({
      provider: 'vnpt',
      sessionId: expect.stringMatching(/^ivs-vnpt-orchestration-/),
      sdkAvailable: false,
      unavailableReason: expect.stringContaining('not SDK-Web /sessions'),
      status: 'AUTO_CHECKING'
    });
    expect(JSON.stringify(response.body)).not.toContain('vnpt-token-key');
    expect(JSON.stringify(response.body)).not.toContain('vnpt-access-token');
    expect(global.fetch).not.toHaveBeenCalled();

    const status = await request(app.getHttpServer()).get('/v1/sellers/me/kyc/status').set(headers).expect(200);
    expect(status.body).toMatchObject({
      sellerId: seller.id,
      status: 'AUTO_CHECKING',
      provider: 'vnpt',
      sessionStatus: 'SDK_WEB_UNAVAILABLE',
      sdkAvailable: false
    });
    expect(JSON.stringify(status.body)).not.toContain('vnpt-token-key');
  });

  it('processes a signed VNPT webhook without converting technical failures into seller rejection', async () => {
    const seller = await registerSeller('seller-vnpt-webhook', 'seller_user_vnpt_webhook');
    const headers = { 'x-user-id': 'seller_user_vnpt_webhook', 'x-seller-id': seller.id };

    const session = await request(app.getHttpServer()).post('/v1/sellers/me/kyc/vnpt/session').set(headers).send({}).expect(201);

    const verifiedPayload = {
      data: {
        eventId: 'vnpt-event-verified',
        sessionId: session.body.sessionId,
        status: 'verified',
        riskScore: 12
      }
    };
    await postSignedWebhook(verifiedPayload).expect(201);

    const manualReviewStatus = await request(app.getHttpServer()).get('/v1/sellers/me/kyc/status').set(headers).expect(200);
    expect(manualReviewStatus.body).toMatchObject({
      status: 'MANUAL_REVIEW',
      providerStatus: 'VERIFIED'
    });

    const technicalPayload = {
      data: {
        eventId: 'vnpt-event-technical',
        sessionId: session.body.sessionId,
        status: 'technical_error',
        message: 'VNPT timeout'
      }
    };
    await postSignedWebhook(technicalPayload).expect(201);

    const afterTechnicalError = await request(app.getHttpServer()).get('/v1/sellers/me/kyc/status').set(headers).expect(200);
    expect(afterTechnicalError.body.status).toBe('MANUAL_REVIEW');
    expect(afterTechnicalError.body.providerStatus).toBe('TECHNICAL_ERROR');
    expect(afterTechnicalError.body.lastTechnicalErrorAt).toBeDefined();
  });

  it('backfills a draft KYC case for legacy sellers before VNPT status/session calls', async () => {
    const legacySeller = await prisma.seller.create({
      data: {
        ownerUserId: 'seller_user_vnpt_legacy',
        code: 'seller-vnpt-legacy',
        displayName: 'seller-vnpt-legacy'
      }
    });
    await prisma.sellerProfile.create({
      data: {
        sellerId: legacySeller.id,
        sellerType: 'BUSINESS',
        legalName: 'Legacy Legal Co',
        taxCode: 'legacy-tax',
        countryCode: 'VN',
        contactEmail: 'legacy@example.test'
      }
    });

    const headers = { 'x-user-id': 'seller_user_vnpt_legacy', 'x-seller-id': legacySeller.id };
    const status = await request(app.getHttpServer()).get('/v1/sellers/me/kyc/status').set(headers).expect(200);

    expect(status.body).toMatchObject({
      sellerId: legacySeller.id,
      status: 'DRAFT'
    });

    const backfilledCase = await prisma.sellerKycCase.findFirst({
      where: { sellerId: legacySeller.id },
      orderBy: { createdAt: 'desc' }
    });
    expect(backfilledCase).toMatchObject({
      sellerId: legacySeller.id,
      status: 'DRAFT'
    });

    const session = await request(app.getHttpServer()).post('/v1/sellers/me/kyc/vnpt/session').set(headers).send({}).expect(201);
    expect(session.body).toMatchObject({
      provider: 'vnpt',
      status: 'AUTO_CHECKING',
      sdkAvailable: false
    });
  });

  it('rejects invalid VNPT webhook signatures', async () => {
    await request(app.getHttpServer())
      .post('/v1/webhooks/vnpt/ekyc')
      .set('x-vnpt-signature', 'invalid')
      .send({ data: { eventId: 'invalid-signature' } })
      .expect(403);
  });

  it('prevents a seller from reading another seller KYC status while allowing admin access', async () => {
    const ownerSeller = await registerSeller('seller-vnpt-owner', 'seller_user_vnpt_owner');
    await registerSeller('seller-vnpt-other', 'seller_user_vnpt_other');

    await request(app.getHttpServer())
      .get('/v1/sellers/me/kyc/status')
      .set({ 'x-user-id': 'seller_user_vnpt_other', 'x-seller-id': ownerSeller.id })
      .expect(404);

    const adminView = await request(app.getHttpServer())
      .get(`/v1/admin/seller-kyc/sellers/${ownerSeller.id}`)
      .set({ 'x-user-id': 'admin_vnpt' })
      .expect(200);

    expect(adminView.body.kycCase).toMatchObject({
      sellerId: ownerSeller.id,
      status: 'DRAFT'
    });
  });

  async function registerSeller(code: string, userId: string) {
    const response = await request(app.getHttpServer())
      .post('/v1/sellers/register')
      .set({ 'x-user-id': userId })
      .send({
        code,
        displayName: code,
        profile: {
          sellerType: 'BUSINESS',
          legalName: `${code} Legal Co`,
          taxCode: `${code}-tax`,
          countryCode: 'VN',
          contactEmail: `${code}@example.test`
        }
      })
      .expect(201);

    return response.body;
  }

  function postSignedWebhook(payload: Record<string, unknown>) {
    const payloadText = JSON.stringify(payload);
    const signature = createHmac('sha256', process.env.VNPT_EKYC_WEBHOOK_SECRET ?? '')
      .update(payloadText, 'utf8')
      .digest('hex');

    return request(app.getHttpServer()).post('/v1/webhooks/vnpt/ekyc').set('x-vnpt-signature', signature).send(payload);
  }

  async function cleanDatabase() {
    await prisma.webhookEvent.deleteMany();
    await prisma.sellerKycDecision.deleteMany();
    await prisma.sellerDocument.deleteMany();
    await prisma.sellerKycCase.deleteMany();
    await prisma.sellerProfile.deleteMany();
    await prisma.seller.deleteMany();
    await prisma.auditLog.deleteMany();
  }
});
