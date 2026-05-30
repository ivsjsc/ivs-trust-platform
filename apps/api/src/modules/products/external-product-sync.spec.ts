import { ExecutionContext, ForbiddenException, NotFoundException, UnauthorizedException } from '@nestjs/common';
import { ProductStatus } from '@ivs/shared-types';
import { ProductsService } from './products.service';
import { InternalKeyGuard } from './internal-key.guard';

type AnyRecord = Record<string, any>;

function buildPrismaStub(initial: { seller?: AnyRecord; product?: AnyRecord | null; user?: AnyRecord } = {}) {
  const store: { product: AnyRecord | null } = { product: initial.product ?? null };
  const upsertCalls: AnyRecord[] = [];

  const prisma = {
    seller: {
      findUnique: jest.fn(async ({ where }: AnyRecord) =>
        initial.seller && initial.seller.id === where.id ? initial.seller : null
      ),
      findFirst: jest.fn(async () => initial.seller ?? null)
    },
    user: {
      findFirst: jest.fn(async () => initial.user ?? null)
    },
    product: {
      findUnique: jest.fn(async () => store.product),
      upsert: jest.fn(async ({ where, create, update }: AnyRecord) => {
        upsertCalls.push({ where, create, update });
        store.product = store.product
          ? { ...store.product, ...update, id: where.id }
          : { id: where.id, version: 1, ...create };
        return store.product;
      }),
      findMany: jest.fn(async () => [])
    },
    productSku: { findMany: jest.fn(async () => []) },
    productBatch: { findMany: jest.fn(async () => []) },
    productDocument: { findMany: jest.fn(async () => []) }
  };

  return { prisma, upsertCalls, store };
}

function buildService(prisma: AnyRecord) {
  const auditLogger = { append: jest.fn(async () => undefined) };
  const qrCoreService = {} as AnyRecord;
  const service = new ProductsService(prisma as any, auditLogger as any, qrCoreService as any);
  return { service, auditLogger };
}

describe('ProductsService.upsertExternalProduct', () => {
  it('creates a new APPROVED product with explicit id and code = productId', async () => {
    const { prisma, upsertCalls } = buildPrismaStub({ seller: { id: 'seller-1', code: 'acfmart' }, product: null });
    const { service, auditLogger } = buildService(prisma);

    const result = await service.upsertExternalProduct({
      sellerId: 'seller-1',
      productId: 'firestore-prod-123',
      name: 'Cà phê ACFMart',
      brand: 'ACFMart',
      actorId: 'user-1'
    });

    expect(upsertCalls).toHaveLength(1);
    expect(upsertCalls[0].where).toEqual({ id: 'firestore-prod-123' });
    expect(upsertCalls[0].create).toMatchObject({
      id: 'firestore-prod-123',
      code: 'firestore-prod-123',
      sellerId: 'seller-1',
      status: ProductStatus.APPROVED
    });
    expect(result.id).toBe('firestore-prod-123');
    expect(auditLogger.append).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PRODUCT_CATALOG_SYNC_CREATE' })
    );
  });

  it('updates an existing product without touching its code', async () => {
    const existing = { id: 'firestore-prod-123', sellerId: 'seller-1', code: 'firestore-prod-123', name: 'Old' };
    const { prisma, upsertCalls } = buildPrismaStub({ seller: { id: 'seller-1' }, product: existing });
    const { service, auditLogger } = buildService(prisma);

    await service.upsertExternalProduct({
      sellerId: 'seller-1',
      productId: 'firestore-prod-123',
      name: 'New name',
      actorId: 'user-1'
    });

    expect(upsertCalls[0].update).toMatchObject({ name: 'New name', status: ProductStatus.APPROVED });
    expect(upsertCalls[0].update.code).toBeUndefined();
    expect(auditLogger.append).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'PRODUCT_CATALOG_SYNC_UPDATE' })
    );
  });

  it('rejects when product belongs to a different seller', async () => {
    const existing = { id: 'p1', sellerId: 'seller-OTHER', code: 'p1' };
    const { prisma } = buildPrismaStub({ seller: { id: 'seller-1' }, product: existing });
    const { service } = buildService(prisma);

    await expect(
      service.upsertExternalProduct({ sellerId: 'seller-1', productId: 'p1', name: 'X', actorId: 'u' })
    ).rejects.toBeInstanceOf(ForbiddenException);
  });

  it('rejects when seller does not exist', async () => {
    const { prisma } = buildPrismaStub({ seller: undefined, product: null });
    const { service } = buildService(prisma);

    await expect(
      service.upsertExternalProduct({ sellerId: 'missing', productId: 'p1', name: 'X', actorId: 'u' })
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('ProductsService.syncCatalogProduct', () => {
  it('resolves the seller from firebaseUid then upserts', async () => {
    const { prisma, upsertCalls } = buildPrismaStub({
      seller: { id: 'seller-1', code: 'acfmart' },
      user: { id: 'user-1', firebaseUid: 'fb-uid' },
      product: null
    });
    const { service } = buildService(prisma);

    const result = await service.syncCatalogProduct({
      firebaseUid: 'fb-uid',
      productId: 'fp-1',
      name: 'Sản phẩm'
    });

    expect(prisma.user.findFirst).toHaveBeenCalled();
    expect(upsertCalls[0].create.sellerId).toBe('seller-1');
    expect(result.id).toBe('fp-1');
  });

  it('throws when no user matches firebaseUid', async () => {
    const { prisma } = buildPrismaStub({ seller: { id: 'seller-1' }, user: undefined, product: null });
    const { service } = buildService(prisma);

    await expect(
      service.syncCatalogProduct({ firebaseUid: 'unknown', productId: 'fp-1', name: 'X' })
    ).rejects.toBeInstanceOf(NotFoundException);
  });
});

describe('InternalKeyGuard', () => {
  const guard = new InternalKeyGuard();

  function makeContext(headerValue?: string): ExecutionContext {
    const request = { header: (name: string) => (name === 'x-internal-key' ? headerValue : undefined) };
    return {
      switchToHttp: () => ({ getRequest: () => request })
    } as unknown as ExecutionContext;
  }

  afterEach(() => {
    delete process.env.INTERNAL_SYNC_KEY;
  });

  it('rejects when INTERNAL_SYNC_KEY is not configured', () => {
    expect(() => guard.canActivate(makeContext('whatever'))).toThrow(UnauthorizedException);
  });

  it('rejects when key is missing or wrong', () => {
    process.env.INTERNAL_SYNC_KEY = 'super-secret';
    expect(() => guard.canActivate(makeContext(undefined))).toThrow(UnauthorizedException);
    expect(() => guard.canActivate(makeContext('wrong'))).toThrow(UnauthorizedException);
  });

  it('allows when key matches', () => {
    process.env.INTERNAL_SYNC_KEY = 'super-secret';
    expect(guard.canActivate(makeContext('super-secret'))).toBe(true);
  });
});
