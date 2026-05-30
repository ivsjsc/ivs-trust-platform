import { BadRequestException, ForbiddenException, Inject, Injectable, NotFoundException } from '@nestjs/common';
import type { AuditLogger } from '@ivs/audit-core';
import { QrCoreService } from '@ivs/qr-core';
import { ProductStatus, QrBatchRequestStatus } from '@ivs/shared-types';
import type { Product, ProductBatch, ProductSku, Seller } from '@prisma/client';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';
import { AUDIT_LOGGER, QR_CORE_SERVICE } from '../qr-core/qr-core.tokens';
import { assertProductStatusTransition } from './product-lifecycle';

const REVIEW_STATUSES = new Set<ProductStatus>([
  ProductStatus.PENDING_REVIEW,
  ProductStatus.SUBMITTED,
  ProductStatus.AI_REVIEWING,
  ProductStatus.MODERATOR_REVIEWING,
  ProductStatus.EXPERT_REVIEWING
]);
const IMPORTANT_PRODUCT_FIELDS = ['name', 'brand', 'category', 'description'] as const;
const BLOCKED_SELLER_STATUSES = new Set(['SUSPENDED', 'REJECTED', 'EXPIRED']);

@Injectable()
export class ProductsService {
  constructor(
    private readonly prisma: PrismaService,
    @Inject(AUDIT_LOGGER) private readonly auditLogger: AuditLogger,
    @Inject(QR_CORE_SERVICE) private readonly qrCoreService: QrCoreService
  ) {}

  async createProduct(input: {
    ownerUserId: string;
    sellerId?: string;
    code?: string;
    name: string;
    brand?: string;
    category?: string;
    description?: string;
    publicRef?: string;
  }) {
    const seller = await this.resolveSeller(input);
    const product = await this.prisma.product.create({
      data: {
        sellerId: seller.id,
        code: input.code ?? `product-${Date.now()}`,
        name: input.name,
        brand: input.brand,
        category: input.category,
        description: input.description,
        publicRef: input.publicRef ?? `product-${Date.now()}`
      }
    });

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'PRODUCT_CREATE',
      entityType: 'product',
      entityId: product.id,
      after: { status: product.status }
    });

    return this.getProductForSeller({ ownerUserId: input.ownerUserId, sellerId: seller.id, productId: product.id });
  }

  /**
   * Đăng ký/cập nhật một sản phẩm catalog (vd Firestore acfmart) đã được duyệt sang
   * trust-platform với ID TƯỜNG MINH = id catalog, để cấp phép tạo tem QR. Idempotent (upsert theo id).
   */
  async upsertExternalProduct(input: {
    sellerId: string;
    productId: string;
    name: string;
    brand?: string;
    category?: string;
    publicRef?: string;
    actorId: string;
  }) {
    const productId = (input.productId ?? '').trim();
    if (!productId) {
      throw new BadRequestException('productId is required');
    }
    const name = (input.name ?? '').trim();
    if (!name) {
      throw new BadRequestException('name is required');
    }

    const seller = await this.prisma.seller.findUnique({ where: { id: input.sellerId } });
    if (!seller) {
      throw new NotFoundException('Seller profile not found');
    }

    const existing = await this.prisma.product.findUnique({ where: { id: productId } });
    if (existing && existing.sellerId !== input.sellerId) {
      throw new ForbiddenException('Product belongs to a different seller');
    }

    const product = await this.prisma.product.upsert({
      where: { id: productId },
      create: {
        id: productId,
        sellerId: input.sellerId,
        code: productId,
        name,
        brand: input.brand,
        category: input.category,
        publicRef: input.publicRef ?? productId,
        status: ProductStatus.APPROVED as any
      },
      update: {
        name,
        brand: input.brand,
        category: input.category,
        publicRef: input.publicRef ?? undefined,
        status: ProductStatus.APPROVED as any
      }
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: existing ? 'PRODUCT_CATALOG_SYNC_UPDATE' : 'PRODUCT_CATALOG_SYNC_CREATE',
      entityType: 'product',
      entityId: product.id,
      after: { status: product.status, name: product.name, brand: product.brand, sellerId: product.sellerId }
    });

    return this.getProductResponse(product.id);
  }

  /**
   * Đồng bộ sản phẩm catalog theo firebaseUid của chủ shop (dùng cho luồng server-to-server,
   * vd Cloud Function on-approval). Resolve seller ACTIVE từ firebaseUid rồi upsert.
   */
  async syncCatalogProduct(input: {
    firebaseUid: string;
    productId: string;
    name: string;
    brand?: string;
    category?: string;
    publicRef?: string;
    actorId?: string;
  }) {
    const firebaseUid = (input.firebaseUid ?? '').trim();
    if (!firebaseUid) {
      throw new BadRequestException('firebaseUid is required');
    }

    const user = await this.prisma.user.findFirst({
      where: { OR: [{ firebaseUid }, { id: firebaseUid }] }
    });
    if (!user) {
      throw new NotFoundException('User not found for firebaseUid');
    }

    const seller = await this.prisma.seller.findFirst({
      where: { ownerUserId: user.id, status: 'ACTIVE' },
      orderBy: { createdAt: 'desc' }
    });
    if (!seller) {
      throw new NotFoundException('No active seller profile for firebaseUid');
    }

    return this.upsertExternalProduct({
      sellerId: seller.id,
      productId: input.productId,
      name: input.name,
      brand: input.brand,
      category: input.category,
      publicRef: input.publicRef,
      actorId: input.actorId ?? `system:catalog-sync:${firebaseUid}`
    });
  }

  async listSellerProducts(input: { ownerUserId: string; sellerId?: string }) {
    const seller = await this.resolveSeller(input);
    const products = await this.prisma.product.findMany({ where: { sellerId: seller.id }, orderBy: { createdAt: 'desc' } });
    return Promise.all(products.map((product) => this.getProductResponse(product.id)));
  }

  async getProductForSeller(input: { ownerUserId: string; sellerId?: string; productId: string }) {
    const seller = await this.resolveSeller(input);
    const product = await this.prisma.product.findUnique({ where: { id: input.productId } });

    if (!product || product.sellerId !== seller.id) {
      throw new NotFoundException('Product not found');
    }

    return this.getProductResponse(product.id);
  }

  async updateProduct(input: { ownerUserId: string; sellerId?: string; productId: string; patch: Record<string, unknown> }) {
    const seller = await this.resolveSeller(input);
    const product = await this.prisma.product.findUnique({ where: { id: input.productId } });

    if (!product || product.sellerId !== seller.id) {
      throw new NotFoundException('Product not found');
    }

    const productStatus = product.status as ProductStatus;
    const importantChanged = IMPORTANT_PRODUCT_FIELDS.some((field) => input.patch[field] !== undefined);

    if (importantChanged && (REVIEW_STATUSES.has(productStatus) || productStatus === ProductStatus.APPROVED)) {
      throw new BadRequestException('Important product fields cannot be changed in the current status');
    }

    const updated = await this.prisma.product.update({
      where: { id: product.id },
      data: {
        name: typeof input.patch.name === 'string' ? input.patch.name : undefined,
        brand: typeof input.patch.brand === 'string' ? input.patch.brand : undefined,
        category: typeof input.patch.category === 'string' ? input.patch.category : undefined,
        description: typeof input.patch.description === 'string' ? input.patch.description : undefined,
        metadata: input.patch.metadata as any
      }
    });

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'PRODUCT_UPDATE',
      entityType: 'product',
      entityId: product.id,
      before: { status: product.status, name: product.name, brand: product.brand, category: product.category },
      after: { status: updated.status, name: updated.name, brand: updated.brand, category: updated.category }
    });

    return this.getProductResponse(product.id);
  }

  async submitProduct(input: { ownerUserId: string; sellerId?: string; productId: string }) {
    const seller = await this.resolveSeller(input);
    const product = await this.prisma.product.findUnique({ where: { id: input.productId } });

    if (!product || product.sellerId !== seller.id) {
      throw new NotFoundException('Product not found');
    }

    const fromStatus = product.status as ProductStatus;

    if (![ProductStatus.DRAFT, ProductStatus.NEED_MORE_INFO].includes(fromStatus)) {
      throw new BadRequestException(`Product cannot be submitted from ${fromStatus}`);
    }

    assertProductStatusTransition(fromStatus, ProductStatus.SUBMITTED);
    const updated = await this.prisma.product.update({
      where: { id: product.id },
      data: { status: ProductStatus.SUBMITTED as any }
    });
    const existingCase = await this.prisma.moderationCase.findFirst({
      where: { entityType: 'product', entityId: product.id, status: { notIn: ['CLOSED', 'REJECTED', 'QR_ALLOWED'] as any } }
    });
    const moderationCase =
      existingCase ??
      (await this.prisma.moderationCase.create({
        data: {
          entityType: 'product',
          entityId: product.id,
          status: 'SELLER_SUBMIT' as any,
          openedBy: input.ownerUserId,
          metadata: { sellerId: seller.id }
        }
      }));

    if (!existingCase) {
      await this.prisma.moderationStep.createMany({
        data: ['AI_SCREENING', 'MODERATOR_REVIEW', 'EXPERT_REVIEW'].map((stepCode) => ({
          caseId: moderationCase.id,
          stepCode,
          status: 'PENDING'
        }))
      });
    }

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'PRODUCT_SUBMIT',
      entityType: 'product',
      entityId: product.id,
      before: { status: fromStatus },
      after: { status: updated.status, moderationCaseId: moderationCase.id }
    });

    return this.getProductResponse(product.id);
  }

  async addSku(input: { ownerUserId: string; sellerId?: string; productId: string; skuCode: string; name?: string; attributes?: Record<string, unknown> }) {
    const product = await this.assertOwnedDraftProduct(input);
    const sku = await this.prisma.productSku.create({
      data: {
        productId: product.id,
        skuCode: input.skuCode,
        name: input.name,
        attributes: input.attributes as any
      }
    });

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'PRODUCT_SKU_CREATE',
      entityType: 'product',
      entityId: product.id,
      after: { skuId: sku.id, skuCode: sku.skuCode }
    });

    return sku;
  }

  async addBatch(input: {
    ownerUserId: string;
    sellerId?: string;
    productId: string;
    skuId: string;
    batchCode: string;
    quantity?: number;
    usesSerials?: boolean;
    serialNos?: string[];
    producedAt?: string;
    expiresAt?: string;
  }) {
    const product = await this.assertOwnedDraftProduct(input);
    const sku = await this.prisma.productSku.findUnique({ where: { id: input.skuId } });

    if (!sku || sku.productId !== product.id) {
      throw new NotFoundException('SKU not found');
    }

    if (!Number.isInteger(input.quantity) || (input.quantity ?? 0) <= 0) {
      throw new BadRequestException('Batch quantity must be greater than 0');
    }

    const batch = await this.prisma.productBatch.create({
      data: {
        productId: product.id,
        skuId: sku.id,
        batchCode: input.batchCode,
        quantity: input.quantity,
        usesSerials: Boolean(input.usesSerials),
        producedAt: input.producedAt ? new Date(input.producedAt) : undefined,
        expiresAt: input.expiresAt ? new Date(input.expiresAt) : undefined
      }
    });

    if (input.usesSerials) {
      await this.prisma.productSerial.createMany({
        data: (input.serialNos ?? []).map((serialNo) => ({
          productId: product.id,
          skuId: sku.id,
          batchId: batch.id,
          serialNo,
          status: 'ACTIVE'
        }))
      });
    }

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'PRODUCT_BATCH_CREATE',
      entityType: 'product',
      entityId: product.id,
      after: { batchId: batch.id, batchCode: batch.batchCode, usesSerials: batch.usesSerials }
    });

    return batch;
  }

  async addDocument(input: {
    ownerUserId: string;
    sellerId?: string;
    productId: string;
    documentType: string;
    storageKey: string;
    checksum?: string;
    metadata?: Record<string, unknown>;
  }) {
    const product = await this.assertOwnedDraftProduct(input);
    const document = await this.prisma.productDocument.create({
      data: {
        productId: product.id,
        documentType: input.documentType,
        storageKey: input.storageKey,
        checksum: input.checksum,
        metadata: input.metadata as any
      }
    });

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'PRODUCT_DOCUMENT_CREATE',
      entityType: 'product',
      entityId: product.id,
      after: { documentId: document.id, documentType: document.documentType }
    });

    return document;
  }

  async requestQrBatch(input: {
    ownerUserId: string;
    sellerId?: string;
    productId: string;
    productBatchId: string;
    quantity: number;
    serialNos?: string[];
  }) {
    const seller = await this.resolveSeller(input);
    const gating = await this.evaluateQrBatchGating({
      sellerId: seller.id,
      productId: input.productId,
      productBatchId: input.productBatchId,
      quantity: input.quantity,
      serialNos: input.serialNos
    });

    if (!gating.allowed || !gating.batch) {
      await this.auditLogger.append({
        actorId: input.ownerUserId,
        action: 'QR_BATCH_REQUEST_BLOCKED',
        entityType: 'product',
        entityId: input.productId,
        after: { allowed: false, reasons: gating.reasons }
      });

      return { allowed: false, reasons: gating.reasons };
    }

    const qrRequest = await this.prisma.qrBatchRequest.create({
      data: {
        sellerId: seller.id,
        productId: input.productId,
        skuId: gating.batch.skuId,
        productBatchId: gating.batch.id,
        quantity: input.quantity,
        serialNos: input.serialNos as any,
        status: QrBatchRequestStatus.PENDING_ADMIN_APPROVAL as any,
        requestedBy: input.ownerUserId
      }
    });

    await this.auditLogger.append({
      actorId: input.ownerUserId,
      action: 'REQUEST_QR_BATCH',
      entityType: 'qr_batch_request',
      entityId: qrRequest.id,
      after: { status: qrRequest.status, productId: input.productId, productBatchId: gating.batch.id }
    });

    return {
      allowed: true,
      qrBatchRequestId: qrRequest.id,
      status: qrRequest.status
    };
  }

  async listQrBatchRequests() {
    return this.prisma.qrBatchRequest.findMany({ orderBy: { createdAt: 'desc' } });
  }

  async getQrBatchRequest(id: string) {
    const qrRequest = await this.prisma.qrBatchRequest.findUnique({ where: { id } });

    if (!qrRequest) {
      throw new NotFoundException('QR batch request not found');
    }

    return qrRequest;
  }

  async approveQrBatchRequest(input: { id: string; actorId: string }) {
    const qrRequest = await this.getQrBatchRequest(input.id);

    if (qrRequest.status !== QrBatchRequestStatus.PENDING_ADMIN_APPROVAL) {
      throw new BadRequestException(`QR batch request cannot be approved from ${qrRequest.status}`);
    }

    const gating = await this.evaluateQrBatchGating({
      sellerId: qrRequest.sellerId,
      productId: qrRequest.productId,
      productBatchId: qrRequest.productBatchId,
      quantity: qrRequest.quantity,
      serialNos: readSerialNos(qrRequest.serialNos)
    });

    if (!gating.allowed || !gating.product || !gating.seller || !gating.sku || !gating.batch) {
      const reasons = gating.reasons.length > 0 ? gating.reasons : ['QR_BATCH_REQUEST_INVALID'];

      await this.auditLogger.append({
        actorId: input.actorId,
        action: 'QR_BATCH_REQUEST_APPROVE_BLOCKED',
        entityType: 'qr_batch_request',
        entityId: qrRequest.id,
        before: { status: qrRequest.status },
        after: { allowed: false, reasons }
      });

      throw new BadRequestException({ allowed: false, reasons });
    }

    const product = gating.product;
    const seller = gating.seller;
    const sku = gating.sku;
    const batch = gating.batch;

    const qrBatch = await this.qrCoreService.createQrBatch({
      sellerId: qrRequest.sellerId,
      productId: qrRequest.productId,
      skuId: qrRequest.skuId,
      quantity: qrRequest.quantity,
      actorId: input.actorId
    });
    const serialNos =
      readSerialNos(qrRequest.serialNos) ?? Array.from({ length: qrRequest.quantity }, (_, index) => `${batch.batchCode}-${index + 1}`);
    await this.qrCoreService.generateQrCodesForBatch({
      batchRecordId: qrBatch.id,
      productId: qrRequest.productId,
      skuId: qrRequest.skuId,
      batchId: qrRequest.productBatchId,
      sellerId: qrRequest.sellerId,
      serialNos,
      productSummary: {
        productId: product.id,
        skuId: sku.id,
        batchId: batch.id,
        name: product.name,
        brand: product.brand ?? undefined,
        skuCode: sku.skuCode,
        batchCode: batch.batchCode,
        publicRef: product.publicRef ?? undefined
      },
      sellerSummary: {
        sellerId: seller.id,
        displayName: seller.displayName,
        verified: true,
        publicRef: seller.code
      }
    });

    const updated = await this.prisma.qrBatchRequest.update({
      where: { id: qrRequest.id },
      data: {
        status: QrBatchRequestStatus.QR_BATCH_CREATED as any,
        qrBatchId: qrBatch.id,
        reviewedBy: input.actorId,
        reviewedAt: new Date()
      }
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'APPROVE_QR_BATCH_REQUEST',
      entityType: 'qr_batch_request',
      entityId: qrRequest.id,
      before: { status: qrRequest.status },
      after: { status: updated.status, qrBatchId: qrBatch.id }
    });
    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'QR_BATCH_CREATED_FROM_APPROVED_REQUEST',
      entityType: 'qr_batch',
      entityId: qrBatch.id,
      after: { qrBatchRequestId: qrRequest.id, quantity: qrRequest.quantity }
    });

    return updated;
  }

  async rejectQrBatchRequest(input: { id: string; actorId: string; reason?: string }) {
    const qrRequest = await this.getQrBatchRequest(input.id);

    if (qrRequest.status !== QrBatchRequestStatus.PENDING_ADMIN_APPROVAL) {
      throw new BadRequestException(`QR batch request cannot be rejected from ${qrRequest.status}`);
    }

    const updated = await this.prisma.qrBatchRequest.update({
      where: { id: qrRequest.id },
      data: {
        status: QrBatchRequestStatus.REJECTED as any,
        reviewedBy: input.actorId,
        reviewedAt: new Date(),
        reasons: input.reason ? [input.reason] : undefined
      }
    });

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'REJECT_QR_BATCH_REQUEST',
      entityType: 'qr_batch_request',
      entityId: qrRequest.id,
      before: { status: qrRequest.status },
      after: { status: updated.status },
      reason: input.reason
    });

    return updated;
  }

  async updateProductStatusForModeration(productId: string, toStatus: ProductStatus, actorId: string, reason: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    const fromStatus = product.status as ProductStatus;
    assertProductStatusTransition(fromStatus, toStatus);
    const updated = await this.prisma.product.update({ where: { id: productId }, data: { status: toStatus as any } });

    await this.auditLogger.append({
      actorId,
      action: 'PRODUCT_STATUS_CHANGED',
      entityType: 'product',
      entityId: productId,
      before: { status: fromStatus },
      after: { status: updated.status },
      reason
    });

    return updated;
  }

  private async assertOwnedDraftProduct(input: { ownerUserId: string; sellerId?: string; productId: string }) {
    const seller = await this.resolveSeller(input);
    const product = await this.prisma.product.findUnique({ where: { id: input.productId } });

    if (!product || product.sellerId !== seller.id) {
      throw new NotFoundException('Product not found');
    }

    if (![ProductStatus.DRAFT, ProductStatus.NEED_MORE_INFO].includes(product.status as ProductStatus)) {
      throw new BadRequestException('Product cannot be changed in the current status');
    }

    return product;
  }

  private async resolveSeller(input: { ownerUserId: string; sellerId?: string }) {
    const seller = input.sellerId
      ? await this.prisma.seller.findUnique({ where: { id: input.sellerId } })
      : await this.prisma.seller.findFirst({ where: { ownerUserId: input.ownerUserId }, orderBy: { createdAt: 'desc' } });

    if (!seller || seller.ownerUserId !== input.ownerUserId) {
      throw new NotFoundException('Seller profile not found');
    }

    return seller;
  }

  private async getProductResponse(productId: string) {
    const product = await this.prisma.product.findUnique({ where: { id: productId } });
    const skus = await this.prisma.productSku.findMany({ where: { productId } });
    const batches = await this.prisma.productBatch.findMany({ where: { productId } });
    const documents = await this.prisma.productDocument.findMany({ where: { productId } });

    if (!product) {
      throw new NotFoundException('Product not found');
    }

    return {
      id: product.id,
      sellerId: product.sellerId,
      code: product.code,
      publicRef: product.publicRef,
      name: product.name,
      brand: product.brand,
      category: product.category,
      description: product.description,
      status: product.status,
      version: product.version,
      skus: skus.map((sku) => ({
        id: sku.id,
        skuCode: sku.skuCode,
        name: sku.name,
        status: sku.status
      })),
      batches: batches.map((batch) => ({
        id: batch.id,
        skuId: batch.skuId,
        batchCode: batch.batchCode,
        quantity: batch.quantity,
        usesSerials: batch.usesSerials,
        status: batch.status,
        producedAt: batch.producedAt,
        expiresAt: batch.expiresAt
      })),
      documents: documents.map((document) => ({
        id: document.id,
        documentType: document.documentType,
        status: 'UPLOADED',
        createdAt: document.createdAt
      }))
    };
  }

  private async evaluateQrBatchGating(input: {
    sellerId: string;
    productId: string;
    productBatchId: string;
    quantity: number;
    serialNos?: string[];
  }): Promise<{
    allowed: boolean;
    reasons: string[];
    seller?: Seller;
    product?: Product;
    sku?: ProductSku;
    batch?: ProductBatch;
  }> {
    const reasons = new Set<string>();

    if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
      reasons.add('QUANTITY_INVALID');
    }

    const [seller, kycCase, product, batch] = await Promise.all([
      this.prisma.seller.findUnique({ where: { id: input.sellerId } }),
      this.prisma.sellerKycCase.findFirst({
        where: { sellerId: input.sellerId },
        orderBy: { createdAt: 'desc' }
      }),
      this.prisma.product.findUnique({ where: { id: input.productId } }),
      this.prisma.productBatch.findUnique({ where: { id: input.productBatchId } })
    ]);

    if (!seller || BLOCKED_SELLER_STATUSES.has(seller.status) || kycCase?.status !== 'APPROVED') {
      reasons.add('SELLER_KYC_NOT_APPROVED');
    }

    if (!product || product.sellerId !== input.sellerId || product.status !== ProductStatus.APPROVED) {
      reasons.add('PRODUCT_NOT_APPROVED');
    }

    let sku: ProductSku | null = null;

    if (!batch || batch.productId !== input.productId) {
      reasons.add('PRODUCT_BATCH_INVALID');
    } else {
      sku = await this.prisma.productSku.findUnique({ where: { id: batch.skuId } });

      if (!sku || sku.productId !== input.productId) {
        reasons.add('PRODUCT_SKU_INVALID');
      }

      if (batch.status !== 'ACTIVE') {
        reasons.add('BATCH_NOT_ACTIVE');
      }

      if (batch.quantity === null || batch.quantity <= 0 || input.quantity > batch.quantity) {
        reasons.add('BATCH_QUANTITY_INVALID');
      }

      if (batch.usesSerials) {
        const serialNos = input.serialNos ?? [];
        const uniqueSerialNos = new Set(serialNos);
        const activeSerialCount = await this.prisma.productSerial.count({
          where: {
            batchId: batch.id,
            serialNo: { in: serialNos },
            status: 'ACTIVE'
          }
        });

        if (serialNos.length !== input.quantity || uniqueSerialNos.size !== serialNos.length || activeSerialCount !== serialNos.length) {
          reasons.add('PRODUCT_SERIALS_INVALID');
        }
      }
    }

    return {
      allowed: reasons.size === 0,
      reasons: Array.from(reasons),
      seller: seller ?? undefined,
      product: product ?? undefined,
      sku: sku ?? undefined,
      batch: batch ?? undefined
    };
  }
}

function readSerialNos(value: unknown): string[] | undefined {
  return Array.isArray(value) && value.every((item) => typeof item === 'string') ? value : undefined;
}
