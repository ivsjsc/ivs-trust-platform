import { INestApplication } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { Test } from '@nestjs/testing';
import request from 'supertest';
import { PrintBatchStatus, QrStatus } from '@ivs/shared-types';
import { FirebaseAuthGuard, USER_RESOLVER } from '@ivs/auth-core';
import { AppModule } from '../src/app.module';
import { PrismaService } from '../src/infrastructure/prisma/prisma.service';

describe('Phase 3 admin QR printing APIs', () => {
  let app: INestApplication;
  let prisma: InMemoryPrismaService;
  const adminHeaders = {
    'x-user-id': 'admin_phase3'
  };

  beforeAll(async () => {
    process.env.QR_HMAC_KEYS = JSON.stringify({ v1: 'phase3-e2e-secret' });
    process.env.QR_HMAC_ACTIVE_KID = 'v1';
    process.env.QR_HMAC_ALGORITHM = 'HMAC-SHA256';
    process.env.USE_IN_MEMORY_REPOSITORIES = 'false';
    process.env.SKIP_PRISMA_CONNECT = 'true';
    process.env.RATE_LIMIT_DISABLED = 'true';
    process.env.REDIS_URL = '';
    process.env.ALLOW_INSECURE_AUTH_HEADERS = 'true';
    process.env.NODE_ENV = 'test';

    prisma = new InMemoryPrismaService();
    const moduleRef = await Test.createTestingModule({
      imports: [AppModule]
    })
      .overrideProvider(PrismaService)
      .useValue(prisma)
      .overrideProvider(USER_RESOLVER)
      .useValue(async (uid: string) => {
        if (uid === 'admin_phase3') {
          return { userId: 'admin_phase3', email: 'admin@test.com', roles: ['OWNER', 'ADMIN'], sellerId: undefined };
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

  beforeEach(() => {
    prisma.reset();
  });

  it('blocks admin printing endpoints without auth', async () => {
    await request(app.getHttpServer()).post('/v1/admin/print-templates').send({}).expect(401);
    await request(app.getHttpServer()).post('/v1/admin/printer-devices').send({}).expect(401);
    await request(app.getHttpServer()).post('/v1/admin/print-jobs').send({}).expect(401);
  });

  it('blocks compliance endpoints without auth', async () => {
    await request(app.getHttpServer()).get('/v1/admin/compliance/qr-batches/batch_1/trace').expect(401);
    await request(app.getHttpServer()).get('/v1/admin/compliance/print-jobs/job_1/audit').expect(401);
    await request(app.getHttpServer()).get('/v1/admin/compliance/qr-codes/public_1/trace').expect(401);
    await request(app.getHttpServer()).get('/v1/admin/compliance/sellers/seller_1/qr-summary').expect(401);
    await request(app.getHttpServer()).get('/v1/admin/compliance/products/product_1/qr-summary').expect(401);
  });

  it('creates and archives print templates with pagination', async () => {
    const created = await createTemplate('tpl-main');
    expect(created.body).toMatchObject({ code: 'tpl-main', status: 'ACTIVE' });

    const listed = await request(app.getHttpServer())
      .get('/v1/admin/print-templates?page=1&limit=1')
      .set(adminHeaders)
      .expect(200);
    expect(listed.body).toMatchObject({ page: 1, limit: 1, total: 1 });
    expect(listed.body.items).toHaveLength(1);

    const archived = await request(app.getHttpServer())
      .post(`/v1/admin/print-templates/${created.body.id}/archive`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    expect(archived.body.status).toBe('ARCHIVED');
  });

  it('creates and revokes printer devices with pagination', async () => {
    const created = await createDevice('printer-main');
    expect(created.body).toMatchObject({ code: 'printer-main', status: 'ACTIVE' });

    const listed = await request(app.getHttpServer())
      .get('/v1/admin/printer-devices?page=1&limit=1')
      .set(adminHeaders)
      .expect(200);
    expect(listed.body).toMatchObject({ page: 1, limit: 1, total: 1 });
    expect(listed.body.items).toHaveLength(1);

    const revoked = await request(app.getHttpServer())
      .post(`/v1/admin/printer-devices/${created.body.id}/revoke`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    expect(revoked.body.status).toBe('REVOKED');
  });

  it('creates a print job from an eligible QR batch and does not leak QR secrets', async () => {
    const template = await createTemplate('tpl-job');
    const fixture = prisma.seedQrBatch({ status: PrintBatchStatus.CREATED, qrStatuses: [QrStatus.CREATED, QrStatus.CREATED] });

    const created = await request(app.getHttpServer())
      .post('/v1/admin/print-jobs')
      .set(adminHeaders)
      .send({
        qrBatchId: fixture.batch.id,
        templateId: template.body.id
      })
      .expect(201);

    expect(created.body).toMatchObject({
      qrBatchId: fixture.batch.id,
      productId: fixture.batch.productId,
      sellerId: fixture.batch.sellerId,
      status: 'DRAFT',
      quantity: 2
    });
    expect(created.body.items).toHaveLength(2);
    expectNoSecretFields(created.body);

    const listed = await request(app.getHttpServer())
      .get('/v1/admin/print-jobs?page=1&limit=1')
      .set(adminHeaders)
      .expect(200);
    expect(listed.body).toMatchObject({ page: 1, limit: 1, total: 1 });
    expect(listed.body.items).toHaveLength(1);
    expectNoSecretFields(listed.body);
  });

  it('rejects a print job for a voided batch', async () => {
    const template = await createTemplate('tpl-invalid');
    const fixture = prisma.seedQrBatch({ status: PrintBatchStatus.VOIDED, qrStatuses: [QrStatus.CREATED] });

    await request(app.getHttpServer())
      .post('/v1/admin/print-jobs')
      .set(adminHeaders)
      .send({
        qrBatchId: fixture.batch.id,
        templateId: template.body.id
      })
      .expect(400);
  });

  it('runs submit, approve, export, mark-printing, and mark-printed lifecycle operations', async () => {
    const template = await createTemplate('tpl-flow');
    const fixture = prisma.seedQrBatch({ status: PrintBatchStatus.CREATED, qrStatuses: [QrStatus.CREATED, QrStatus.CREATED] });
    const created = await createPrintJob(fixture.batch.id, template.body.id);

    const submitted = await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${created.body.id}/submit`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    expect(submitted.body.status).toBe('SUBMITTED');

    const approved = await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${created.body.id}/approve`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    expect(approved.body.status).toBe('APPROVED');

    const exported = await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${created.body.id}/export`)
      .set(adminHeaders)
      .send({ format: 'PDF_MANIFEST' })
      .expect(201);
    expect(exported.body.status).toBe('EXPORTED');
    expect(exported.body.exportFiles).toHaveLength(1);
    expect(prisma.data.printExportFile).toHaveLength(1);
    expectNoSecretFields(exported.body);

    const printing = await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${created.body.id}/mark-printing`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    expect(printing.body.status).toBe('PRINTING');

    const printed = await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${created.body.id}/mark-printed`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    expect(printed.body.status).toBe('PRINTED');
    expect(printed.body.items.map((item: { status: string }) => item.status)).toEqual(['PRINTED', 'PRINTED']);
    expectNoSecretFields(printed.body);
  });

  it('rejects mark-printed and activation before the required lifecycle state', async () => {
    const template = await createTemplate('tpl-invalid-flow');
    const fixture = prisma.seedQrBatch({ status: PrintBatchStatus.CREATED, qrStatuses: [QrStatus.CREATED] });
    const created = await createPrintJob(fixture.batch.id, template.body.id);

    await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${created.body.id}/mark-printed`)
      .set(adminHeaders)
      .send({})
      .expect(400);

    await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${created.body.id}/activate`)
      .set(adminHeaders)
      .send({})
      .expect(400);
  });

  it('activates a printed job and only updates linked QR codes', async () => {
    const template = await createTemplate('tpl-activate');
    const fixture = prisma.seedQrBatch({ status: PrintBatchStatus.CREATED, qrStatuses: [QrStatus.CREATED, QrStatus.CREATED] });
    const outside = prisma.seedQrBatch({ status: PrintBatchStatus.CREATED, qrStatuses: [QrStatus.PRINTED] });
    const printed = await createPrintedPrintJob(fixture.batch.id, template.body.id);

    const activated = await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${printed.body.id}/activate`)
      .set(adminHeaders)
      .send({})
      .expect(201);

    expect(activated.body.status).toBe('ACTIVATED');
    expect(activated.body.activatedAt).toBeDefined();
    expect(activated.body.activatedQrCodeCount).toBe(2);
    expect(prisma.data.qrCode.filter((qrCode) => qrCode.batchId === fixture.batch.id).map((qrCode) => qrCode.status)).toEqual([
      QrStatus.ACTIVATED,
      QrStatus.ACTIVATED
    ]);
    expect(prisma.data.qrCode.find((qrCode) => qrCode.id === outside.qrCodes[0].id).status).toBe(QrStatus.PRINTED);
    expect(prisma.data.qrStatusLog.filter((log) => log.toStatus === QrStatus.ACTIVATED)).toHaveLength(2);
    expect(prisma.data.auditLog.some((log) => log.action === 'PRINT_JOB_ACTIVATED')).toBe(true);
    expectNoSecretFields(activated.body);

    const repeated = await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${printed.body.id}/activate`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    expect(repeated.body.status).toBe('ACTIVATED');
  });

  it('rejects activation for invalid or inconsistent QR code states', async () => {
    const template = await createTemplate('tpl-activation-reject');
    const invalidFixture = prisma.seedQrBatch({ status: PrintBatchStatus.CREATED, qrStatuses: [QrStatus.CREATED] });
    const invalidPrinted = await createPrintedPrintJob(invalidFixture.batch.id, template.body.id);
    prisma.data.qrCode.find((qrCode) => qrCode.batchId === invalidFixture.batch.id).status = QrStatus.VOIDED;

    await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${invalidPrinted.body.id}/activate`)
      .set(adminHeaders)
      .send({})
      .expect(400);

    const partialFixture = prisma.seedQrBatch({ status: PrintBatchStatus.CREATED, qrStatuses: [QrStatus.CREATED, QrStatus.CREATED] });
    const partialPrinted = await createPrintedPrintJob(partialFixture.batch.id, template.body.id);
    prisma.data.qrCode.find((qrCode) => qrCode.batchId === partialFixture.batch.id).status = QrStatus.PENDING_PRINT;

    await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${partialPrinted.body.id}/activate`)
      .set(adminHeaders)
      .send({})
      .expect(400);
  });

  it('returns sanitized compliance traces and QR summaries', async () => {
    const template = await createTemplate('tpl-compliance');
    const device = await createDevice('printer-compliance');
    const fixture = prisma.seedQrBatch({ status: PrintBatchStatus.CREATED, qrStatuses: [QrStatus.CREATED, QrStatus.CREATED] });
    const printed = await createPrintedPrintJob(fixture.batch.id, template.body.id, device.body.id);
    const activated = await request(app.getHttpServer())
      .post(`/v1/admin/print-jobs/${printed.body.id}/activate`)
      .set(adminHeaders)
      .send({})
      .expect(201);
    const qrCode = fixture.qrCodes[0];
    prisma.createScanFixture(qrCode.id, qrCode.publicCode);

    const qrTrace = await request(app.getHttpServer())
      .get(`/v1/admin/compliance/qr-codes/${qrCode.publicCode}/trace`)
      .set(adminHeaders)
      .expect(200);
    expect(qrTrace.body).toMatchObject({
      publicCode: qrCode.publicCode,
      currentStatus: 'ACTIVATED',
      qrBatchId: fixture.batch.id
    });
    expect(qrTrace.body.printJobSummary).toMatchObject({ id: activated.body.id, status: 'ACTIVATED' });
    expect(qrTrace.body.scanSummary.totalScans).toBe(1);
    expectNoSecretFields(qrTrace.body);

    const batchTrace = await request(app.getHttpServer())
      .get(`/v1/admin/compliance/qr-batches/${fixture.batch.id}/trace`)
      .set(adminHeaders)
      .expect(200);
    expect(batchTrace.body.generatedCount).toBe(2);
    expect(batchTrace.body.activationCount).toBe(2);
    expect(batchTrace.body.printJobsSummary).toHaveLength(1);
    expectNoSecretFields(batchTrace.body);

    const printAudit = await request(app.getHttpServer())
      .get(`/v1/admin/compliance/print-jobs/${activated.body.id}/audit`)
      .set(adminHeaders)
      .expect(200);
    expect(printAudit.body.exportFiles).toHaveLength(1);
    expect(printAudit.body.lifecycleTimeline.some((entry: { action: string }) => entry.action === 'PRINT_JOB_ACTIVATED')).toBe(true);
    expectNoSecretFields(printAudit.body);

    const sellerSummary = await request(app.getHttpServer())
      .get(`/v1/admin/compliance/sellers/${fixture.batch.sellerId}/qr-summary`)
      .set(adminHeaders)
      .expect(200);
    expect(sellerSummary.body).toMatchObject({
      totalBatches: 1,
      totalQrCodes: 2,
      activationCount: 2
    });
    expect(sellerSummary.body.countsByQrStatus.ACTIVATED).toBe(2);

    const productSummary = await request(app.getHttpServer())
      .get(`/v1/admin/compliance/products/${fixture.batch.productId}/qr-summary`)
      .set(adminHeaders)
      .expect(200);
    expect(productSummary.body).toMatchObject({
      totalBatches: 1,
      totalQrCodes: 2,
      activationCount: 2
    });
    expect(productSummary.body.countsByQrStatus.ACTIVATED).toBe(2);
    expectNoSecretFields(productSummary.body);
  });

  async function createTemplate(code: string) {
    return request(app.getHttpServer())
      .post('/v1/admin/print-templates')
      .set(adminHeaders)
      .send({
        code,
        name: code,
        widthMm: 50,
        heightMm: 30,
        dpi: 300,
        format: 'PDF_MANIFEST',
        layoutJson: { qr: { x: 1, y: 1 } }
      })
      .expect(201);
  }

  async function createDevice(code: string) {
    return request(app.getHttpServer())
      .post('/v1/admin/printer-devices')
      .set(adminHeaders)
      .send({
        code,
        name: code,
        provider: 'mock',
        model: 'mock-printer'
      })
      .expect(201);
  }

  async function createPrintJob(qrBatchId: string, templateId: string, printerDeviceId?: string) {
    return request(app.getHttpServer())
      .post('/v1/admin/print-jobs')
      .set(adminHeaders)
      .send({ qrBatchId, templateId, printerDeviceId })
      .expect(201);
  }

  async function createPrintedPrintJob(qrBatchId: string, templateId: string, printerDeviceId?: string) {
    const created = await createPrintJob(qrBatchId, templateId, printerDeviceId);
    await request(app.getHttpServer()).post(`/v1/admin/print-jobs/${created.body.id}/submit`).set(adminHeaders).send({}).expect(201);
    await request(app.getHttpServer()).post(`/v1/admin/print-jobs/${created.body.id}/approve`).set(adminHeaders).send({}).expect(201);
    await request(app.getHttpServer()).post(`/v1/admin/print-jobs/${created.body.id}/export`).set(adminHeaders).send({}).expect(201);
    await request(app.getHttpServer()).post(`/v1/admin/print-jobs/${created.body.id}/mark-printing`).set(adminHeaders).send({}).expect(201);
    return request(app.getHttpServer()).post(`/v1/admin/print-jobs/${created.body.id}/mark-printed`).set(adminHeaders).send({}).expect(201);
  }
});

class InMemoryPrismaService {
  data: Record<string, any[]> = {};
  private sequence = 0;

  constructor() {
    this.reset();
  }

  reset() {
    this.sequence = 0;
    this.data = {
      printTemplate: [],
      printerDevice: [],
      printJob: [],
      printJobItem: [],
      printExportFile: [],
      seller: [],
      product: [],
      qrBatch: [],
      qrCode: [],
      qrBatchRequest: [],
      qrStatusLog: [],
      scanLog: [],
      scanRiskEvent: [],
      auditLog: []
    };
  }

  printTemplate = this.model('printTemplate');
  printerDevice = this.model('printerDevice');
  printJob = this.model('printJob');
  printJobItem = this.model('printJobItem');
  printExportFile = this.model('printExportFile');
  seller = this.model('seller');
  product = this.model('product');
  qrBatch = this.model('qrBatch');
  qrCode = this.model('qrCode');
  qrBatchRequest = this.model('qrBatchRequest');
  qrStatusLog = this.model('qrStatusLog');
  scanLog = this.model('scanLog');
  scanRiskEvent = this.model('scanRiskEvent');
  auditLog = this.model('auditLog');

  async $transaction<T>(callback: (tx: this) => Promise<T>): Promise<T> {
    return callback(this);
  }

  seedQrBatch(input: { status: PrintBatchStatus; qrStatuses: QrStatus[] }) {
    const seller = this.createRow('seller', {
      code: `seller_code_${this.sequence + 1}`,
      displayName: `Seller ${this.sequence + 1}`,
      status: 'ACTIVE'
    });
    const product = this.createRow('product', {
      sellerId: seller.id,
      code: `product_code_${this.sequence + 1}`,
      name: `Product ${this.sequence + 1}`,
      brand: 'Brand',
      category: 'category',
      publicRef: `public_ref_${this.sequence + 1}`,
      status: 'APPROVED'
    });
    const batch = this.createRow('qrBatch', {
      sellerId: seller.id,
      productId: product.id,
      skuId: `sku_${this.sequence + 1}`,
      quantity: input.qrStatuses.length,
      status: input.status
    });
    const qrCodes = input.qrStatuses.map((status, index) =>
      this.createRow('qrCode', {
        batchId: batch.id,
        publicCode: `${batch.id}_public_${index + 1}`,
        qrTokenHash: `token_hash_${index + 1}`,
        productHash: `product_hash_${index + 1}`,
        payloadVersion: '1',
        hmacKid: 'v1',
        signature: `signature_${index + 1}`,
        status,
        productId: batch.productId,
        skuId: batch.skuId,
        productBatchId: `product_batch_${index + 1}`,
        serialNo: `${batch.id}_serial_${index + 1}`,
        sellerId: batch.sellerId
      })
    );
    return { batch, qrCodes };
  }

  createScanFixture(qrCodeId: string, publicCode: string) {
    const scanLog = this.createRow('scanLog', {
      qrCodeId,
      publicCode,
      result: 'GENUINE',
      qrStatus: QrStatus.ACTIVATED,
      ipHash: 'ip_hash',
      userAgent: 'jest'
    });
    const riskEvent = this.createRow('scanRiskEvent', {
      scanLogId: scanLog.id,
      qrCodeId,
      ruleCode: 'SCAN_FREQUENCY_ANOMALY',
      severity: 'LOW',
      message: 'Mock risk event'
    });
    return { scanLog, riskEvent };
  }

  private model(name: string) {
    return {
      create: async (args: any) => this.createRow(name, args.data),
      createMany: async (args: any) => {
        for (const data of args.data) {
          this.createRow(name, data);
        }
        return { count: args.data.length };
      },
      findUnique: async (args: any) => this.findRows(name, { where: args.where })[0] ?? null,
      findFirst: async (args: any) => this.findRows(name, args)[0] ?? null,
      findMany: async (args: any = {}) => this.findRows(name, args),
      count: async (args: any = {}) => this.findRows(name, args).length,
      update: async (args: any) => this.updateRow(name, args.where, args.data),
      updateMany: async (args: any) => this.updateRows(name, args.where, args.data)
    };
  }

  private createRow(name: string, data: any) {
    const now = new Date();
    const row = {
      id: data.id ?? `${name}_${++this.sequence}`,
      ...data,
      createdAt: data.createdAt ?? now,
      updatedAt: data.updatedAt ?? now
    };
    this.data[name].push(row);
    return row;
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

    if (args.select) {
      return rows.map((row) => selectFields(row, args.select));
    }

    return rows;
  }

  private updateRow(name: string, where: any, data: any) {
    const row = this.data[name].find((item) => matchesWhere(item, where));

    if (!row) {
      throw new Error(`${name} not found`);
    }

    Object.assign(row, cleanUndefined(data), { updatedAt: new Date() });
    return row;
  }

  private updateRows(name: string, where: any, data: any) {
    const rows = this.data[name].filter((row) => matchesWhere(row, where));

    for (const row of rows) {
      Object.assign(row, cleanUndefined(data), { updatedAt: new Date() });
    }

    return { count: rows.length };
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

function selectFields(row: any, select: Record<string, boolean>) {
  return Object.entries(select).reduce<Record<string, unknown>>((selected, [key, include]) => {
    if (include) {
      selected[key] = row[key];
    }
    return selected;
  }, {});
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
