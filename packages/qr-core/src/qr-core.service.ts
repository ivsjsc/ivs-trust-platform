import type { AuditLogger } from '@ivs/audit-core';
import { generatePublicCode, isoTimestamp } from '@ivs/common';
import {
  PrintBatchStatus,
  ProductSummary,
  PublicProductSummary,
  PublicSellerSummary,
  PublicVerifyResponse,
  QrStatus,
  SellerSummary
} from '@ivs/shared-types';
import type { BlockchainAnchoringAdapter } from './blockchain-anchoring.adapter';
import { assertQrStatusTransition } from './lifecycle';
import { ProductHashInput, generateProductHash } from './product-hash';
import type { HmacKeyProvider, QrPayloadV1 } from './hmac';
import { QR_PAYLOAD_VERSION, signQrPayload, verifyQrPayloadSignature } from './hmac';
import type { QrBatchRecord, QrCodeRecord, QrRepository } from './repositories';

export interface CreateQrCodeInput extends ProductHashInput {
  batchRecordId?: string;
  publicCode?: string;
  productSummary?: ProductSummary;
  sellerSummary?: SellerSummary;
  expiresAt?: Date;
}

export interface GenerateQrCodesForBatchInput {
  batchRecordId: string;
  productId: string;
  skuId: string;
  batchId: string;
  sellerId: string;
  serialNos: string[];
  createdTimestamp?: Date;
  productSummary?: Omit<ProductSummary, 'serialNo'>;
  sellerSummary?: SellerSummary;
  expiresAt?: Date;
}

export interface VerifyQrCodeDetails {
  response: PublicVerifyResponse;
  publicCode: string;
  qrCodeId?: string;
  qrStatus?: QrStatus;
  productSummary?: PublicProductSummary;
  sellerSummary?: PublicSellerSummary;
}

export class QrCoreService {
  constructor(
    private readonly repository: QrRepository,
    private readonly keyProvider: HmacKeyProvider,
    private readonly auditLogger: AuditLogger,
    private readonly anchoringAdapter?: BlockchainAnchoringAdapter
  ) {}

  async createQrBatch(input: {
    sellerId: string;
    productId: string;
    skuId?: string;
    quantity: number;
    actorId?: string;
  }): Promise<QrBatchRecord> {
    const batch = await this.repository.createBatch(input);
    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'QR_BATCH_CREATED',
      entityType: 'qr_batch',
      entityId: batch.id,
      after: { status: batch.status, quantity: batch.quantity }
    });
    return batch;
  }

  async generateQrCodesForBatch(input: GenerateQrCodesForBatchInput): Promise<QrCodeRecord[]> {
    const createdAt = input.createdTimestamp ?? new Date();
    const codes: QrCodeRecord[] = [];

    for (const serialNo of input.serialNos) {
      const code = await this.createQrCode({
        batchRecordId: input.batchRecordId,
        productId: input.productId,
        skuId: input.skuId,
        batchId: input.batchId,
        sellerId: input.sellerId,
        serialNo,
        createdTimestamp: createdAt,
        expiresAt: input.expiresAt,
        productSummary: {
          ...input.productSummary,
          productId: input.productId,
          skuId: input.skuId,
          batchId: input.batchId,
          serialNo
        },
        sellerSummary: input.sellerSummary
      });
      codes.push(code);
    }

    if (this.anchoringAdapter) {
      await this.anchoringAdapter.anchorQrBatch({
        batchId: input.batchRecordId,
        qrCodeIds: codes.map((code) => code.id)
      });
    }

    await this.auditLogger.append({
      action: 'QR_BATCH_GENERATED',
      entityType: 'qr_batch',
      entityId: input.batchRecordId,
      after: { qrCodeCount: codes.length }
    });

    return codes;
  }

  async getBatch(batchId: string): Promise<QrBatchRecord | undefined> {
    return this.repository.findBatchById(batchId);
  }

  async getQrCodeByPublicCode(publicCode: string): Promise<QrCodeRecord | undefined> {
    return this.repository.findByPublicCode(publicCode);
  }

  async getCodesByBatchId(batchId: string): Promise<QrCodeRecord[]> {
    return this.repository.findCodesByBatchId(batchId);
  }

  async markBatchPendingPrint(batchId: string, actorId?: string): Promise<QrBatchRecord> {
    return this.transitionBatch({
      batchId,
      batchStatus: PrintBatchStatus.PENDING_PRINT,
      qrStatus: QrStatus.PENDING_PRINT,
      reason: 'QR batch queued for printing',
      actorId
    });
  }

  async markBatchPrinted(batchId: string, actorId?: string): Promise<QrBatchRecord> {
    return this.transitionBatch({
      batchId,
      batchStatus: PrintBatchStatus.PRINTED,
      qrStatus: QrStatus.PRINTED,
      reason: 'QR batch printed',
      actorId
    });
  }

  async activateBatch(batchId: string, actorId?: string): Promise<QrBatchRecord> {
    return this.transitionBatch({
      batchId,
      qrStatus: QrStatus.ACTIVATED,
      reason: 'QR batch activated',
      actorId
    });
  }

  /**
   * Phát hành & kích hoạt cả lô tem trong 1 thao tác cho seller: đưa từng mã đi tuần tự
   * CREATED -> PENDING_PRINT -> PRINTED -> ACTIVATED (vòng đời không cho nhảy thẳng).
   * Idempotent: mã đã ACTIVATED/GENUINE bỏ qua; mã ngoài luồng (VOIDED/EXPIRED/LOCKED…) giữ nguyên.
   * Sau khi kích hoạt, lần quét verify đầu tiên sẽ chuyển ACTIVATED -> GENUINE ("Chính hãng").
   */
  async publishAndActivateBatch(
    batchId: string,
    actorId?: string
  ): Promise<{ batch: QrBatchRecord; activated: number; total: number }> {
    const batch = await this.repository.findBatchById(batchId);
    if (!batch) {
      throw new Error(`QR batch not found: ${batchId}`);
    }

    const path = [QrStatus.CREATED, QrStatus.PENDING_PRINT, QrStatus.PRINTED, QrStatus.ACTIVATED];
    const codes = await this.repository.findCodesByBatchId(batchId);
    let activated = 0;

    for (const code of codes) {
      if (code.status === QrStatus.ACTIVATED || code.status === QrStatus.GENUINE) {
        activated += 1;
        continue;
      }
      const fromIdx = path.indexOf(code.status);
      if (fromIdx < 0) {
        continue; // ngoài luồng kích hoạt (VOIDED/EXPIRED/LOCKED/RECALLED…) -> giữ nguyên
      }
      for (let i = fromIdx + 1; i < path.length; i += 1) {
        await this.transition(code.publicCode, path[i], 'QR batch published & activated by seller', actorId);
      }
      activated += 1;
    }

    const updatedBatch =
      batch.status === PrintBatchStatus.PRINTED
        ? batch
        : await this.repository.updateBatchStatus({ batchId, status: PrintBatchStatus.PRINTED });

    await this.auditLogger.append({
      actorId,
      action: 'QR_BATCH_ACTIVATED',
      entityType: 'qr_batch',
      entityId: batch.id,
      before: { status: batch.status },
      after: { status: updatedBatch.status, qrStatus: QrStatus.ACTIVATED },
      reason: 'Seller published & activated QR batch',
      metadata: { activated, total: codes.length }
    });

    return { batch: updatedBatch, activated, total: codes.length };
  }

  async lockBatch(batchId: string, actorId?: string): Promise<QrBatchRecord> {
    return this.transitionBatch({
      batchId,
      qrStatus: QrStatus.LOCKED,
      reason: 'QR batch locked',
      actorId
    });
  }

  async voidBatch(batchId: string, actorId?: string): Promise<QrBatchRecord> {
    return this.transitionBatch({
      batchId,
      batchStatus: PrintBatchStatus.VOIDED,
      qrStatus: QrStatus.VOIDED,
      reason: 'QR batch voided',
      actorId
    });
  }

  async createQrCode(input: CreateQrCodeInput): Promise<QrCodeRecord> {
    const createdAt = new Date(input.createdTimestamp);
    const publicCode = input.publicCode ?? generatePublicCode();
    const productHash = generateProductHash(input);
    const signed = signQrPayload(
      {
        version: '1',
        publicCode,
        productHash,
        issuedAt: isoTimestamp(createdAt)
      },
      this.keyProvider
    );

    const record = await this.repository.saveCode({
      batchId: input.batchRecordId,
      publicCode,
      qrToken: signed.token,
      productHash,
      signature: signed.signature,
      hmacKid: signed.payload.kid,
      payloadVersion: signed.payload.version,
      status: QrStatus.CREATED,
      productId: input.productId,
      skuId: input.skuId,
      productBatchId: input.batchId,
      serialNo: input.serialNo,
      sellerId: input.sellerId,
      productSummary: input.productSummary,
      sellerSummary: input.sellerSummary,
      createdAt,
      expiresAt: input.expiresAt
    });

    await this.repository.appendStatusLog({
      qrCodeId: record.id,
      toStatus: QrStatus.CREATED,
      reason: 'QR code created'
    });
    await this.auditLogger.append({
      action: 'QR_CODE_CREATED',
      entityType: 'qr_code',
      entityId: record.id,
      after: { status: QrStatus.CREATED, publicCode: record.publicCode }
    });

    return record;
  }

  async activateQrCode(publicCode: string, actorId?: string): Promise<QrCodeRecord> {
    return this.transition(publicCode, QrStatus.ACTIVATED, 'QR code activated', actorId);
  }

  async markPendingPrint(
    publicCode: string,
    actorId?: string,
    reason = 'QR code queued for printing'
  ): Promise<QrCodeRecord> {
    return this.transition(publicCode, QrStatus.PENDING_PRINT, reason, actorId);
  }

  async markPrinted(publicCode: string, actorId?: string, reason = 'QR code printed'): Promise<QrCodeRecord> {
    return this.transition(publicCode, QrStatus.PRINTED, reason, actorId);
  }

  async voidQrCode(publicCode: string, actorId?: string, reason = 'QR code voided'): Promise<QrCodeRecord> {
    return this.transition(publicCode, QrStatus.VOIDED, reason, actorId);
  }

  async expireQrCode(publicCode: string, actorId?: string, reason = 'QR code expired'): Promise<QrCodeRecord> {
    return this.transition(publicCode, QrStatus.EXPIRED, reason, actorId);
  }

  async lockQrCode(publicCode: string, actorId?: string, reason = 'QR code locked'): Promise<QrCodeRecord> {
    return this.transition(publicCode, QrStatus.LOCKED, reason, actorId);
  }

  async markSuspect(publicCode: string, actorId?: string, reason = 'QR code marked suspect'): Promise<QrCodeRecord> {
    return this.transition(publicCode, QrStatus.SUSPECT, reason, actorId);
  }

  async verifyQrCode(publicCode: string, now = new Date()): Promise<PublicVerifyResponse> {
    return (await this.verifyQrCodeDetailed(publicCode, now)).response;
  }

  async verifyQrCodeDetailed(publicCode: string, now = new Date()): Promise<VerifyQrCodeDetails> {
    const qrCode = await this.repository.findByPublicCode(publicCode);

    if (!qrCode) {
      return {
        publicCode,
        response: invalidVerifyResponse()
      };
    }

    const signatureResult = verifyQrPayloadSignature(buildPayloadFromQrCode(qrCode), qrCode.signature, this.keyProvider);

    if (!signatureResult.valid || !signatureResult.payload || qrCode.productHash !== signatureResult.payload.productHash) {
      return {
        publicCode,
        qrCodeId: qrCode.id,
        qrStatus: qrCode.status,
        response: invalidVerifyResponse()
      };
    }

    if (qrCode.expiresAt && qrCode.expiresAt.getTime() <= now.getTime()) {
      if (qrCode.status !== QrStatus.EXPIRED && qrCode.status !== QrStatus.VOIDED) {
        await this.transition(qrCode.publicCode, QrStatus.EXPIRED, 'QR code expired during verification');
      }
      const response: PublicVerifyResponse = {
        result: 'EXPIRED',
        productSummary: sanitizeProductSummary(qrCode.productSummary),
        sellerSummary: sanitizeSellerSummary(qrCode.sellerSummary),
        warningMessage: 'QR code has expired.',
        supportAction: 'Contact seller or IVS support for replacement verification.'
      };
      return toDetails(qrCode, response, QrStatus.EXPIRED);
    }

    if (qrCode.status === QrStatus.ACTIVATED) {
      const updated = await this.transition(qrCode.publicCode, QrStatus.GENUINE, 'QR code verified as genuine');
      return toDetails(updated, this.toPublicVerifyResponse(updated));
    }

    if (qrCode.status === QrStatus.GENUINE) {
      return toDetails(qrCode, this.toPublicVerifyResponse(qrCode));
    }

    if (qrCode.status === QrStatus.SUSPECT || qrCode.status === QrStatus.LOCKED || qrCode.status === QrStatus.RECALLED) {
      const response: PublicVerifyResponse = {
        result: 'SUSPECT',
        productSummary: sanitizeProductSummary(qrCode.productSummary),
        sellerSummary: sanitizeSellerSummary(qrCode.sellerSummary),
        warningMessage: 'QR code requires additional review.',
        supportAction: 'Open a support case and retain purchase evidence.'
      };
      return toDetails(qrCode, response);
    }

    if (qrCode.status === QrStatus.VOIDED) {
      const response: PublicVerifyResponse = {
        result: 'VOIDED',
        warningMessage: 'QR code has been voided and is no longer valid.',
        supportAction: 'Contact IVS support if this product was recently purchased.'
      };
      return toDetails(qrCode, response);
    }

    if (qrCode.status === QrStatus.EXPIRED) {
      const response: PublicVerifyResponse = {
        result: 'EXPIRED',
        productSummary: sanitizeProductSummary(qrCode.productSummary),
        sellerSummary: sanitizeSellerSummary(qrCode.sellerSummary),
        warningMessage: 'QR code has expired.',
        supportAction: 'Contact seller or IVS support for replacement verification.'
      };
      return toDetails(qrCode, response);
    }

    return toDetails(qrCode, {
      result: 'INVALID',
      warningMessage: 'QR code cannot be verified.',
      supportAction: 'Contact IVS support with the QR code photo and purchase evidence.'
    });
  }

  private async transition(publicCode: string, toStatus: QrStatus, reason: string, actorId?: string): Promise<QrCodeRecord> {
    const existing = await this.repository.findByPublicCode(publicCode);

    if (!existing) {
      throw new Error(`QR code not found: ${publicCode}`);
    }

    if (existing.status === toStatus) {
      return existing;
    }

    assertQrStatusTransition(existing.status, toStatus);
    const updated = await this.repository.updateStatus({
      qrCodeId: existing.id,
      status: toStatus,
      activatedAt: toStatus === QrStatus.ACTIVATED ? new Date() : existing.activatedAt
    });

    await this.repository.appendStatusLog({
      qrCodeId: existing.id,
      fromStatus: existing.status,
      toStatus,
      reason,
      actorId
    });

    await this.auditLogger.append({
      actorId,
      action: 'QR_STATUS_CHANGED',
      entityType: 'qr_code',
      entityId: existing.id,
      before: { status: existing.status },
      after: { status: toStatus },
      reason
    });

    return updated;
  }

  toPublicVerifyResponse(qrCode: QrCodeRecord): PublicVerifyResponse {
    if (qrCode.status === QrStatus.SUSPECT || qrCode.status === QrStatus.LOCKED || qrCode.status === QrStatus.RECALLED) {
      return {
        result: 'SUSPECT',
        productSummary: sanitizeProductSummary(qrCode.productSummary),
        sellerSummary: sanitizeSellerSummary(qrCode.sellerSummary),
        warningMessage: 'QR code requires additional review.',
        supportAction: 'Open a support case and retain purchase evidence.'
      };
    }

    if (qrCode.status === QrStatus.VOIDED) {
      return {
        result: 'VOIDED',
        warningMessage: 'QR code has been voided and is no longer valid.',
        supportAction: 'Contact IVS support if this product was recently purchased.'
      };
    }

    if (qrCode.status === QrStatus.EXPIRED) {
      return {
        result: 'EXPIRED',
        productSummary: sanitizeProductSummary(qrCode.productSummary),
        sellerSummary: sanitizeSellerSummary(qrCode.sellerSummary),
        warningMessage: 'QR code has expired.',
        supportAction: 'Contact seller or IVS support for replacement verification.'
      };
    }

    if (qrCode.status === QrStatus.GENUINE || qrCode.status === QrStatus.ACTIVATED) {
      return {
        result: 'GENUINE',
        productSummary: sanitizeProductSummary(qrCode.productSummary),
        sellerSummary: sanitizeSellerSummary(qrCode.sellerSummary),
        warningMessage: null,
        supportAction: null
      };
    }

    return invalidVerifyResponse();
  }

  private async transitionBatch(input: {
    batchId: string;
    batchStatus?: PrintBatchStatus;
    qrStatus: QrStatus;
    reason: string;
    actorId?: string;
  }): Promise<QrBatchRecord> {
    const batch = await this.repository.findBatchById(input.batchId);

    if (!batch) {
      throw new Error(`QR batch not found: ${input.batchId}`);
    }

    const codes = await this.repository.findCodesByBatchId(input.batchId);

    for (const code of codes) {
      await this.transition(code.publicCode, input.qrStatus, input.reason, input.actorId);
    }

    const updatedBatch = input.batchStatus
      ? await this.repository.updateBatchStatus({ batchId: input.batchId, status: input.batchStatus })
      : batch;

    await this.auditLogger.append({
      actorId: input.actorId,
      action: 'QR_BATCH_STATUS_CHANGED',
      entityType: 'qr_batch',
      entityId: batch.id,
      before: { status: batch.status },
      after: { status: updatedBatch.status, qrStatus: input.qrStatus },
      reason: input.reason,
      metadata: { qrCodeCount: codes.length }
    });

    return updatedBatch;
  }
}

function buildPayloadFromQrCode(qrCode: QrCodeRecord): QrPayloadV1 {
  return {
    version: qrCode.payloadVersion as typeof QR_PAYLOAD_VERSION,
    kid: qrCode.hmacKid,
    publicCode: qrCode.publicCode,
    productHash: qrCode.productHash,
    issuedAt: isoTimestamp(qrCode.createdAt)
  };
}

function toDetails(qrCode: QrCodeRecord, response: PublicVerifyResponse, qrStatus = qrCode.status): VerifyQrCodeDetails {
  return {
    response,
    publicCode: qrCode.publicCode,
    qrCodeId: qrCode.id,
    qrStatus,
    productSummary: sanitizeProductSummary(qrCode.productSummary),
    sellerSummary: sanitizeSellerSummary(qrCode.sellerSummary)
  };
}

function sanitizeProductSummary(summary: ProductSummary | undefined): PublicProductSummary | undefined {
  if (!summary) {
    return undefined;
  }

  return {
    name: summary.name,
    brand: summary.brand,
    skuCode: summary.skuCode,
    batchCode: summary.batchCode,
    publicRef: summary.publicRef
  };
}

function sanitizeSellerSummary(summary: SellerSummary | undefined): PublicSellerSummary | undefined {
  if (!summary) {
    return undefined;
  }

  return {
    displayName: summary.displayName,
    verified: summary.verified,
    publicRef: summary.publicRef
  };
}

function invalidVerifyResponse(): PublicVerifyResponse {
  return {
    result: 'INVALID',
    warningMessage: 'QR code cannot be verified.',
    supportAction: 'Contact IVS support with the QR code photo and purchase evidence.'
  };
}
