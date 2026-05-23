import { createHash } from 'crypto';
import { PrintBatchStatus, QrStatus } from '@ivs/shared-types';
import type {
  CreateQrBatchInput,
  QrBatchRecord,
  QrCodeRecord,
  QrRepository,
  QrStatusLogRecord,
  SaveQrCodeInput
} from '@ivs/qr-core';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export class PrismaQrRepository implements QrRepository {
  constructor(private readonly prisma: PrismaService) {}

  async createBatch(input: CreateQrBatchInput): Promise<QrBatchRecord> {
    const batch = await this.prisma.qrBatch.create({
      data: {
        sellerId: input.sellerId,
        productId: input.productId,
        skuId: input.skuId,
        quantity: input.quantity
      }
    });

    return {
      id: batch.id,
      sellerId: batch.sellerId,
      productId: batch.productId,
      skuId: batch.skuId ?? undefined,
      quantity: batch.quantity,
      status: batch.status as PrintBatchStatus,
      createdAt: batch.createdAt
    };
  }

  async findBatchById(batchId: string): Promise<QrBatchRecord | undefined> {
    const batch = await this.prisma.qrBatch.findUnique({ where: { id: batchId } });

    if (!batch) {
      return undefined;
    }

    return {
      id: batch.id,
      sellerId: batch.sellerId,
      productId: batch.productId,
      skuId: batch.skuId ?? undefined,
      quantity: batch.quantity,
      status: batch.status as PrintBatchStatus,
      createdAt: batch.createdAt
    };
  }

  async updateBatchStatus(input: { batchId: string; status: PrintBatchStatus }): Promise<QrBatchRecord> {
    const batch = await this.prisma.qrBatch.update({
      where: { id: input.batchId },
      data: { status: input.status as any }
    });

    return {
      id: batch.id,
      sellerId: batch.sellerId,
      productId: batch.productId,
      skuId: batch.skuId ?? undefined,
      quantity: batch.quantity,
      status: batch.status as PrintBatchStatus,
      createdAt: batch.createdAt
    };
  }

  async saveCode(input: SaveQrCodeInput): Promise<QrCodeRecord> {
    const row = await this.prisma.qrCode.create({
      data: {
        id: input.id,
        batchId: input.batchId,
        publicCode: input.publicCode,
        qrTokenHash: hashToken(input.qrToken),
        productHash: input.productHash,
        payloadVersion: input.payloadVersion,
        hmacKid: input.hmacKid,
        signature: input.signature,
        status: input.status as any,
        productId: input.productId,
        skuId: input.skuId,
        productBatchId: input.productBatchId,
        serialNo: input.serialNo,
        sellerId: input.sellerId,
        activatedAt: input.activatedAt,
        expiresAt: input.expiresAt,
        metadata: {
          productSummary: input.productSummary,
          sellerSummary: input.sellerSummary
        } as any,
        createdAt: input.createdAt
      }
    });

    return this.toQrCodeRecord(row, input.qrToken);
  }

  async findByPublicCode(publicCode: string): Promise<QrCodeRecord | undefined> {
    const row = await this.prisma.qrCode.findUnique({ where: { publicCode } });
    return row ? this.toQrCodeRecord(row, '') : undefined;
  }

  async findCodesByBatchId(batchId: string): Promise<QrCodeRecord[]> {
    const rows = await this.prisma.qrCode.findMany({ where: { batchId } });
    return rows.map((row) => this.toQrCodeRecord(row, ''));
  }

  async updateStatus(input: { qrCodeId: string; status: QrStatus; activatedAt?: Date }): Promise<QrCodeRecord> {
    const row = await this.prisma.qrCode.update({
      where: { id: input.qrCodeId },
      data: {
        status: input.status as any,
        activatedAt: input.activatedAt
      }
    });

    return this.toQrCodeRecord(row, '');
  }

  async appendStatusLog(
    input: Omit<QrStatusLogRecord, 'id' | 'createdAt'> & { createdAt?: Date }
  ): Promise<QrStatusLogRecord> {
    const row = await this.prisma.qrStatusLog.create({
      data: {
        qrCodeId: input.qrCodeId,
        fromStatus: input.fromStatus as any,
        toStatus: input.toStatus as any,
        reason: input.reason,
        actorId: input.actorId,
        createdAt: input.createdAt
      }
    });

    return {
      id: row.id,
      qrCodeId: row.qrCodeId,
      fromStatus: (row.fromStatus as QrStatus | null) ?? undefined,
      toStatus: row.toStatus as QrStatus,
      reason: row.reason ?? undefined,
      actorId: row.actorId ?? undefined,
      createdAt: row.createdAt
    };
  }

  private toQrCodeRecord(row: any, qrToken: string): QrCodeRecord {
    const metadata = row.metadata && typeof row.metadata === 'object' ? (row.metadata as Record<string, unknown>) : {};

    return {
      id: row.id,
      batchId: row.batchId ?? undefined,
      publicCode: row.publicCode,
      qrToken,
      productHash: row.productHash,
      signature: row.signature,
      hmacKid: row.hmacKid,
      payloadVersion: row.payloadVersion,
      status: row.status as QrStatus,
      productId: row.productId,
      skuId: row.skuId,
      productBatchId: row.productBatchId,
      serialNo: row.serialNo,
      sellerId: row.sellerId,
      productSummary: metadata.productSummary as QrCodeRecord['productSummary'],
      sellerSummary: metadata.sellerSummary as QrCodeRecord['sellerSummary'],
      createdAt: row.createdAt,
      activatedAt: row.activatedAt ?? undefined,
      expiresAt: row.expiresAt ?? undefined
    };
  }
}

function hashToken(token: string): string {
  return createHash('sha256').update(token, 'utf8').digest('hex');
}
