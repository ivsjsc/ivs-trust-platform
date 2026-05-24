import { INestApplication } from '@nestjs/common';
import { Test } from '@nestjs/testing';
import type { Request as ExpressRequest } from 'express';
import request from 'supertest';
import { USER_RESOLVER } from '@ivs/auth-core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';
import { getActorId, getAdminActorId } from '../src/modules/common/request-context';

const describeIfDb = process.env.DATABASE_URL && !process.env.DATABASE_URL.includes('skip') ? describe : describe.skip;

describeIfDb('Phase 2 KYC, product moderation, and QR batch request workflow', () => {
  let app: INestApplication;
  let prisma: PrismaService;
  const adminHeaders = {
    'x-user-id': 'admin_phase2'
  };
  const sellerHeaders = {
    'x-user-id': 'seller_user_phase2'
  };

  beforeAll(async () => {
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'phase2-e2e-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';
    process.env.QR_HMAC_ALGORITHM = 'HMAC-SHA256';
    process.env.USE_IN_MEMORY_REPOSITORIES = 'false';
    process.env.SKIP_PRISMA_CONNECT = 'true';
    process.env.DATABASE_URL = process.env.DATABASE_URL || 'postgresql://skip:skip@localhost:5432/skip';
    process.env.RATE_LIMIT_DISABLED = 'true';
    process.env.REDIS_URL = '';
    process.env.ALLOW_INSECURE_AUTH_HEADERS = 'true';
    process.env.NODE_ENV = 'test';

    const moduleRef = await Test.createTestingModule({
      imports: [AppModule]
    })
      .overrideProvider(USER_RESOLVER)
      .useValue(async (uid: string) => {
        if (uid === 'admin_phase2') {
          return { userId: 'admin_phase2', email: 'admin@test.com', roles: ['OWNER', 'ADMIN'], sellerId: undefined };
        }
        if (uid.startsWith('seller_user_')) {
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
  });

  it('blocks admin endpoints without auth', async () => {
    await request(app.getHttpServer()).get('/v1/admin/moderation/cases').expect(401);
    await request(app.getHttpServer()).post('/v1/admin/seller-kyc/case_1/approve').send({}).expect(401);
  });

  it('keeps seller onboarding authenticated and protected routes closed to unauthenticated or seller users', async () => {
    await request(app.getHttpServer())
      .post('/v1/sellers/register')
      .send({
        code: 'seller-phase2-unauth-register',
        displayName: 'seller-phase2-unauth-register',
        profile: {
          sellerType: 'BUSINESS',
          legalName: 'Unauthenticated Seller Co',
          countryCode: 'VN',
          contactEmail: 'seller-phase2-unauth-register@example.test'
        }
      })
      .expect(401);

    await request(app.getHttpServer()).get('/v1/sellers/me').expect(401);
    await request(app.getHttpServer()).post('/v1/sellers/me/kyc/submit').send({ documents: [] }).expect(401);
    await request(app.getHttpServer()).get('/v1/admin/qr/dashboard').expect(401);
    await request(app.getHttpServer()).get('/v1/admin/qr/dashboard').set(sellerHeaders).expect(403);

    const seller = await registerSeller('seller-phase2-auth-register', { 'x-user-id': 'seller_user_contract' });

    expect(seller).toMatchObject({
      code: 'seller-phase2-auth-register',
      displayName: 'seller-phase2-auth-register',
      status: 'ACTIVE',
      kycStatus: 'DRAFT'
    });
  });

  it('enforces Seller KYC + product approval + valid batch before QR batch request approval', async () => {
    const seller = await registerSeller('seller-phase2-main', sellerHeaders);
    const sellerScopedHeaders = { ...sellerHeaders, 'x-seller-id': seller.id };

    const kyc = await request(app.getHttpServer())
      .post('/v1/sellers/me/kyc/submit')
      .set(sellerScopedHeaders)
      .send({
        documents: [
          {
            documentType: 'BUSINESS_LICENSE',
            storageKey: 'seller-documents/business-license.pdf',
            checksum: 'checksum-1'
          }
        ]
      })
      .expect(201);

    expect(kyc.body.status).toBe('MANUAL_REVIEW');
    expect(JSON.stringify(kyc.body)).not.toContain('rawResponse');
    expect(kyc.body).not.toHaveProperty('providerReference');
    expect(kyc.body).not.toHaveProperty('riskScore');
    const kycCase = await getLatestKycCase(seller.id);

    const product = await createSubmittedProduct(sellerScopedHeaders, 'approved-product');
    const blockedBeforeKyc = await request(app.getHttpServer())
      .post(`/v1/sellers/me/products/${product.productId}/qr-batches/request`)
      .set(sellerScopedHeaders)
      .send({
        productBatchId: product.batchId,
        quantity: 2,
        serialNos: ['approved-product-serial-1', 'approved-product-serial-2']
      })
      .expect(201);

    expect(blockedBeforeKyc.body).toMatchObject({
      allowed: false,
      reasons: expect.arrayContaining(['SELLER_KYC_NOT_APPROVED', 'PRODUCT_NOT_APPROVED'])
    });

    await approveProductViaModeration(product.productId);

    const blockedWithoutKyc = await request(app.getHttpServer())
      .post(`/v1/sellers/me/products/${product.productId}/qr-batches/request`)
      .set(sellerScopedHeaders)
      .send({
        productBatchId: product.batchId,
        quantity: 2,
        serialNos: ['approved-product-serial-1', 'approved-product-serial-2']
      })
      .expect(201);

    expect(blockedWithoutKyc.body).toMatchObject({
      allowed: false,
      reasons: ['SELLER_KYC_NOT_APPROVED']
    });

    await request(app.getHttpServer())
      .post(`/v1/admin/seller-kyc/${kycCase.id}/approve`)
      .set(adminHeaders)
      .send({ reason: 'KYC approved for phase2 e2e' })
      .expect(201);

    const allowed = await request(app.getHttpServer())
      .post(`/v1/sellers/me/products/${product.productId}/qr-batches/request`)
      .set(sellerScopedHeaders)
      .send({
        productBatchId: product.batchId,
        quantity: 2,
        serialNos: ['approved-product-serial-1', 'approved-product-serial-2']
      })
      .expect(201);

    expect(allowed.body).toMatchObject({
      allowed: true,
      status: 'PENDING_ADMIN_APPROVAL'
    });

    const approvedRequest = await request(app.getHttpServer())
      .post(`/v1/admin/qr-batch-requests/${allowed.body.qrBatchRequestId}/approve`)
      .set(adminHeaders)
      .send({})
      .expect(201);

    expect(approvedRequest.body.status).toBe('QR_BATCH_CREATED');
    expect(approvedRequest.body.qrBatchId).toBeDefined();

    const auditActions = await prisma.auditLog.findMany({
      where: {
        action: {
          in: [
            'SELLER_REGISTER',
            'SELLER_SUBMIT_KYC',
            'SELLER_KYC_APPROVED',
            'PRODUCT_CREATE',
            'PRODUCT_SUBMIT',
            'AI_SCREENING_DECISION',
            'MODERATOR_DECISION',
            'EXPERT_DECISION',
            'REQUEST_QR_BATCH',
            'APPROVE_QR_BATCH_REQUEST',
            'QR_BATCH_CREATED_FROM_APPROVED_REQUEST'
          ]
        }
      }
    });

    expect(auditActions.map((entry) => entry.action)).toEqual(
      expect.arrayContaining([
        'SELLER_REGISTER',
        'SELLER_SUBMIT_KYC',
        'SELLER_KYC_APPROVED',
        'PRODUCT_CREATE',
        'PRODUCT_SUBMIT',
        'AI_SCREENING_DECISION',
        'MODERATOR_DECISION',
        'EXPERT_DECISION',
        'REQUEST_QR_BATCH',
        'APPROVE_QR_BATCH_REQUEST',
        'QR_BATCH_CREATED_FROM_APPROVED_REQUEST'
      ])
    );
  });

  it('supports moderation reject and need-more-info paths', async () => {
    const rejectSeller = await registerSeller('seller-phase2-reject', { 'x-user-id': 'seller_user_reject' });
    const rejectHeaders = { 'x-user-id': 'seller_user_reject', 'x-seller-id': rejectSeller.id };
    const rejectProduct = await createSubmittedProduct(rejectHeaders, 'reject-product');
    const rejectCase = await getModerationCaseForProduct(rejectProduct.productId);

    await request(app.getHttpServer())
      .post(`/v1/admin/moderation/cases/${rejectCase.id}/ai-screen`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    await request(app.getHttpServer())
      .post(`/v1/admin/moderation/cases/${rejectCase.id}/moderator-reject`)
      .set(adminHeaders)
      .send({ reason: 'Moderator reject path' })
      .expect(201);

    await expect(prisma.product.findUnique({ where: { id: rejectProduct.productId } })).resolves.toMatchObject({
      status: 'REJECTED'
    });

    const nmiSeller = await registerSeller('seller-phase2-nmi', { 'x-user-id': 'seller_user_nmi' });
    const nmiHeaders = { 'x-user-id': 'seller_user_nmi', 'x-seller-id': nmiSeller.id };
    const nmiProduct = await createSubmittedProduct(nmiHeaders, 'need-more-info-product', { includeDocument: false });
    const nmiCase = await getModerationCaseForProduct(nmiProduct.productId);

    await request(app.getHttpServer())
      .post(`/v1/admin/moderation/cases/${nmiCase.id}/ai-screen`)
      .set(adminHeaders)
      .send({})
      .expect(201);

    await expect(prisma.product.findUnique({ where: { id: nmiProduct.productId } })).resolves.toMatchObject({
      status: 'NEED_MORE_INFO'
    });
  });

  it('rejects QR approval if KYC is suspended after a valid request', async () => {
    const fixture = await createApprovedQrBatchRequest('toc-kyc', 'seller_user_toc_kyc');
    const qrBatchCountBefore = await prisma.qrBatch.count();

    await request(app.getHttpServer())
      .post(`/v1/admin/seller-kyc/${fixture.kycCaseId}/suspend`)
      .set(adminHeaders)
      .send({ reason: 'Suspended after QR request' })
      .expect(201);

    const response = await request(app.getHttpServer())
      .post(`/v1/admin/qr-batch-requests/${fixture.qrBatchRequestId}/approve`)
      .set(adminHeaders)
      .send({})
      .expect(400);

    expect(errorPayload(response.body)).toMatchObject({
      allowed: false,
      reasons: expect.arrayContaining(['SELLER_KYC_NOT_APPROVED'])
    });
    await expect(prisma.qrBatch.count()).resolves.toBe(qrBatchCountBefore);
    await expect(prisma.qrBatchRequest.findUnique({ where: { id: fixture.qrBatchRequestId } })).resolves.toMatchObject({
      status: 'PENDING_ADMIN_APPROVAL',
      qrBatchId: null
    });
    await expect(
      prisma.auditLog.findFirst({
        where: { action: 'QR_BATCH_REQUEST_APPROVE_BLOCKED', entityId: fixture.qrBatchRequestId }
      })
    ).resolves.toBeTruthy();
  });

  it('rejects QR approval if product is locked after a valid request', async () => {
    const fixture = await createApprovedQrBatchRequest('toc-product', 'seller_user_toc_product');
    const qrBatchCountBefore = await prisma.qrBatch.count();

    await prisma.product.update({
      where: { id: fixture.productId },
      data: { status: 'LOCKED' as any }
    });

    const response = await request(app.getHttpServer())
      .post(`/v1/admin/qr-batch-requests/${fixture.qrBatchRequestId}/approve`)
      .set(adminHeaders)
      .send({})
      .expect(400);

    expect(errorPayload(response.body)).toMatchObject({
      allowed: false,
      reasons: expect.arrayContaining(['PRODUCT_NOT_APPROVED'])
    });
    await expect(prisma.qrBatch.count()).resolves.toBe(qrBatchCountBefore);
    await expect(prisma.qrBatchRequest.findUnique({ where: { id: fixture.qrBatchRequestId } })).resolves.toMatchObject({
      status: 'PENDING_ADMIN_APPROVAL',
      qrBatchId: null
    });
  });

  it('rejects QR approval if batch is no longer active after a valid request', async () => {
    const fixture = await createApprovedQrBatchRequest('toc-batch', 'seller_user_toc_batch');
    const qrBatchCountBefore = await prisma.qrBatch.count();

    await prisma.productBatch.update({
      where: { id: fixture.batchId },
      data: { status: 'LOCKED' }
    });

    const response = await request(app.getHttpServer())
      .post(`/v1/admin/qr-batch-requests/${fixture.qrBatchRequestId}/approve`)
      .set(adminHeaders)
      .send({})
      .expect(400);

    expect(errorPayload(response.body)).toMatchObject({
      allowed: false,
      reasons: expect.arrayContaining(['BATCH_NOT_ACTIVE'])
    });
    await expect(prisma.qrBatch.count()).resolves.toBe(qrBatchCountBefore);
  });

  it('does not leak internal eKYC fields from seller-facing KYC response', async () => {
    const seller = await registerSeller('seller-phase2-kyc-sanitize', { 'x-user-id': 'seller_user_kyc_sanitize' });
    const headers = { 'x-user-id': 'seller_user_kyc_sanitize', 'x-seller-id': seller.id };

    await request(app.getHttpServer())
      .post('/v1/sellers/me/kyc/submit')
      .set(headers)
      .send({
        documents: [
          {
            documentType: 'BUSINESS_LICENSE',
            storageKey: 'seller-documents/sanitize.pdf',
            checksum: 'checksum-sanitize'
          }
        ]
      })
      .expect(201);

    const response = await request(app.getHttpServer()).get('/v1/sellers/me/kyc').set(headers).expect(200);
    expect(response.body).not.toHaveProperty('providerReference');
    expect(response.body).not.toHaveProperty('riskScore');
    expect(JSON.stringify(response.body)).not.toContain('rawResponse');
    expect(JSON.stringify(response.body)).not.toContain('storageKey');
    expect(JSON.stringify(response.body)).not.toContain('checksum');
  });

  it('rejects missing request context in production while preserving test/dev fallback', () => {
    const originalNodeEnv = process.env.NODE_ENV;
    const missingHeaderRequest = { header: jest.fn().mockReturnValue(undefined) } as unknown as ExpressRequest;

    try {
      process.env.NODE_ENV = 'production';
      expect(() => getActorId(missingHeaderRequest)).toThrow('Authenticated user is required');
      expect(() => getAdminActorId(missingHeaderRequest)).toThrow('Authenticated admin user is required');

      process.env.NODE_ENV = 'test';
      expect(getActorId(missingHeaderRequest)).toBe('user:local-dev');
      expect(getAdminActorId(missingHeaderRequest)).toBe('admin:local-dev');
    } finally {
      process.env.NODE_ENV = originalNodeEnv;
    }
  });

  it('masks taxCode in seller-facing profile response', async () => {
    const seller = await registerSeller(
      'seller-phase2-tax-mask',
      { 'x-user-id': 'seller_user_tax_mask' },
      {
        taxCode: '1234567890'
      }
    );

    expect(seller.profile.taxCode).toBe('***7890');
  });

  it('rejects non-positive quantities for batches and QR requests', async () => {
    const seller = await registerSeller('seller-phase2-qty', { 'x-user-id': 'seller_user_qty' });
    const headers = { 'x-user-id': 'seller_user_qty', 'x-seller-id': seller.id };
    const product = await request(app.getHttpServer())
      .post('/v1/products')
      .set(headers)
      .send({
        code: 'qty-product',
        publicRef: 'qty-product-public',
        name: 'Quantity Product',
        brand: 'Quantity Brand',
        category: 'coffee',
        description: 'quantity guard'
      })
      .expect(201);
    const sku = await request(app.getHttpServer())
      .post(`/v1/products/${product.body.id}/skus`)
      .set(headers)
      .send({
        skuCode: 'qty-SKU',
        name: 'Quantity SKU'
      })
      .expect(201);

    await request(app.getHttpServer())
      .post(`/v1/products/${product.body.id}/batches`)
      .set(headers)
      .send({
        skuId: sku.body.id,
        batchCode: 'qty-BATCH',
        quantity: 0
      })
      .expect(400);

    const blocked = await request(app.getHttpServer())
      .post(`/v1/sellers/me/products/${product.body.id}/qr-batches/request`)
      .set(headers)
      .send({
        productBatchId: 'missing-batch',
        quantity: 0
      })
      .expect(201);

    expect(blocked.body).toMatchObject({
      allowed: false,
      reasons: expect.arrayContaining(['QUANTITY_INVALID'])
    });
  });

  async function registerSeller(
    code: string,
    headers: Record<string, string>,
    profileOverrides: { taxCode?: string } = {}
  ) {
    const response = await request(app.getHttpServer())
      .post('/v1/sellers/register')
      .set(headers)
      .send({
        code,
        displayName: code,
        profile: {
          sellerType: 'BUSINESS',
          legalName: `${code} Legal Co`,
          taxCode: profileOverrides.taxCode ?? `${code}-tax`,
          countryCode: 'VN',
          contactEmail: `${code}@example.test`
        }
      })
      .expect(201);

    return response.body;
  }

  async function createSubmittedProduct(
    headers: Record<string, string>,
    code: string,
    options: { includeDocument?: boolean } = {}
  ) {
    const product = await request(app.getHttpServer())
      .post('/v1/products')
      .set(headers)
      .send({
        code,
        publicRef: `${code}-public`,
        name: `${code} Product`,
        brand: `${code} Brand`,
        category: 'coffee',
        description: `${code} description`
      })
      .expect(201);
    const sku = await request(app.getHttpServer())
      .post(`/v1/products/${product.body.id}/skus`)
      .set(headers)
      .send({
        skuCode: `${code}-SKU`,
        name: `${code} SKU`
      })
      .expect(201);
    const batch = await request(app.getHttpServer())
      .post(`/v1/products/${product.body.id}/batches`)
      .set(headers)
      .send({
        skuId: sku.body.id,
        batchCode: `${code}-BATCH`,
        quantity: 2,
        usesSerials: true,
        serialNos: [`${code}-serial-1`, `${code}-serial-2`]
      })
      .expect(201);

    if (options.includeDocument !== false) {
      await request(app.getHttpServer())
        .post(`/v1/products/${product.body.id}/documents`)
        .set(headers)
        .send({
          documentType: 'CERTIFICATE_OF_ORIGIN',
          storageKey: `${code}/certificate.pdf`,
          checksum: `${code}-checksum`
        })
        .expect(201);
    }

    await request(app.getHttpServer()).post(`/v1/products/${product.body.id}/submit`).set(headers).send({}).expect(201);

    return {
      productId: product.body.id,
      skuId: sku.body.id,
      batchId: batch.body.id,
      serialNos: [`${code}-serial-1`, `${code}-serial-2`]
    };
  }

  async function createApprovedQrBatchRequest(seed: string, userId: string) {
    const seller = await registerSeller(`seller-${seed}`, { 'x-user-id': userId });
    const headers = { 'x-user-id': userId, 'x-seller-id': seller.id };

    await request(app.getHttpServer())
      .post('/v1/sellers/me/kyc/submit')
      .set(headers)
      .send({
        documents: [
          {
            documentType: 'BUSINESS_LICENSE',
            storageKey: `${seed}/business-license.pdf`,
            checksum: `${seed}-seller-checksum`
          }
        ]
      })
      .expect(201);

    const kycCase = await getLatestKycCase(seller.id);
    await request(app.getHttpServer())
      .post(`/v1/admin/seller-kyc/${kycCase.id}/approve`)
      .set(adminHeaders)
      .send({ reason: `${seed} approved` })
      .expect(201);

    const product = await createSubmittedProduct(headers, `${seed}-product`);
    await approveProductViaModeration(product.productId);

    const qrRequest = await request(app.getHttpServer())
      .post(`/v1/sellers/me/products/${product.productId}/qr-batches/request`)
      .set(headers)
      .send({
        productBatchId: product.batchId,
        quantity: 2,
        serialNos: product.serialNos
      })
      .expect(201);

    expect(qrRequest.body).toMatchObject({
      allowed: true,
      status: 'PENDING_ADMIN_APPROVAL'
    });

    return {
      sellerId: seller.id,
      kycCaseId: kycCase.id,
      productId: product.productId,
      batchId: product.batchId,
      qrBatchRequestId: qrRequest.body.qrBatchRequestId
    };
  }

  async function approveProductViaModeration(productId: string) {
    const moderationCase = await getModerationCaseForProduct(productId);

    await request(app.getHttpServer())
      .post(`/v1/admin/moderation/cases/${moderationCase.id}/moderator-approve`)
      .set(adminHeaders)
      .send({})
      .expect(400);
    await request(app.getHttpServer())
      .post(`/v1/admin/moderation/cases/${moderationCase.id}/ai-screen`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    await request(app.getHttpServer())
      .post(`/v1/admin/moderation/cases/${moderationCase.id}/moderator-approve`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    await request(app.getHttpServer())
      .post(`/v1/admin/moderation/cases/${moderationCase.id}/expert-approve`)
      .set(adminHeaders)
      .send({})
      .expect(201);
  }

  async function getModerationCaseForProduct(productId: string) {
    const moderationCase = await prisma.moderationCase.findFirst({
      where: { entityType: 'product', entityId: productId },
      orderBy: { createdAt: 'desc' }
    });

    expect(moderationCase).toBeTruthy();
    return moderationCase as NonNullable<typeof moderationCase>;
  }

  async function getLatestKycCase(sellerId: string) {
    const kycCase = await prisma.sellerKycCase.findFirst({
      where: { sellerId },
      orderBy: { createdAt: 'desc' }
    });

    expect(kycCase).toBeTruthy();
    return kycCase as NonNullable<typeof kycCase>;
  }

  function errorPayload(body: any) {
    return body.allowed !== undefined ? body : body.message;
  }

  async function cleanDatabase() {
    await prisma.scanRiskEvent.deleteMany();
    await prisma.scanLog.deleteMany();
    await prisma.qrStatusLog.deleteMany();
    await prisma.qrCode.deleteMany();
    await prisma.qrBatchRequest.deleteMany();
    await prisma.qrBatch.deleteMany();
    await prisma.productSerial.deleteMany();
    await prisma.productDocument.deleteMany();
    await prisma.productImage.deleteMany();
    await prisma.productBatch.deleteMany();
    await prisma.productSku.deleteMany();
    await prisma.moderationDecision.deleteMany();
    await prisma.moderationComment.deleteMany();
    await prisma.moderationStep.deleteMany();
    await prisma.moderationCase.deleteMany();
    await prisma.product.deleteMany();
    await prisma.sellerKycDecision.deleteMany();
    await prisma.sellerDocument.deleteMany();
    await prisma.sellerKycCase.deleteMany();
    await prisma.sellerProfile.deleteMany();
    await prisma.seller.deleteMany();
    await prisma.auditLog.deleteMany();
  }
});
