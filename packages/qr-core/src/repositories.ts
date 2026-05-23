import { PrintBatchStatus, QrStatus } from '@ivs/shared-types';
import type { ProductSummary, SellerSummary } from '@ivs/shared-types';

export interface QrBatchRecord {
  id: string;
  sellerId: string;
  productId: string;
  skuId?: string;
  quantity: number;
  status: PrintBatchStatus;
  createdAt: Date;
}

export interface QrCodeRecord {
  id: string;
  batchId?: string;
  publicCode: string;
  qrToken: string;
  productHash: string;
  signature: string;
  hmacKid: string;
  payloadVersion: string;
  status: QrStatus;
  productId: string;
  skuId: string;
  productBatchId: string;
  serialNo: string;
  sellerId: string;
  productSummary?: ProductSummary;
  sellerSummary?: SellerSummary;
  createdAt: Date;
  activatedAt?: Date;
  expiresAt?: Date;
}

export interface QrStatusLogRecord {
  id: string;
  qrCodeId: string;
  fromStatus?: QrStatus;
  toStatus: QrStatus;
  reason?: string;
  actorId?: string;
  createdAt: Date;
}

export interface CreateQrBatchInput {
  sellerId: string;
  productId: string;
  skuId?: string;
  quantity: number;
}

export interface SaveQrCodeInput extends Omit<QrCodeRecord, 'id'> {
  id?: string;
}

export interface QrRepository {
  createBatch(input: CreateQrBatchInput): Promise<QrBatchRecord>;
  findBatchById(batchId: string): Promise<QrBatchRecord | undefined>;
  updateBatchStatus(input: { batchId: string; status: PrintBatchStatus }): Promise<QrBatchRecord>;
  saveCode(input: SaveQrCodeInput): Promise<QrCodeRecord>;
  findByPublicCode(publicCode: string): Promise<QrCodeRecord | undefined>;
  findCodesByBatchId(batchId: string): Promise<QrCodeRecord[]>;
  updateStatus(input: {
    qrCodeId: string;
    status: QrStatus;
    activatedAt?: Date;
  }): Promise<QrCodeRecord>;
  appendStatusLog(input: Omit<QrStatusLogRecord, 'id' | 'createdAt'> & { createdAt?: Date }): Promise<QrStatusLogRecord>;
}

export class InMemoryQrRepository implements QrRepository {
  private readonly batches = new Map<string, QrBatchRecord>();
  private readonly codes = new Map<string, QrCodeRecord>();
  private readonly publicCodeIndex = new Map<string, string>();
  private readonly statusLogs: QrStatusLogRecord[] = [];
  private sequence = 0;

  async createBatch(input: CreateQrBatchInput): Promise<QrBatchRecord> {
    const batch: QrBatchRecord = {
      id: `qrb_${++this.sequence}`,
      sellerId: input.sellerId,
      productId: input.productId,
      skuId: input.skuId,
      quantity: input.quantity,
      status: PrintBatchStatus.CREATED,
      createdAt: new Date()
    };
    this.batches.set(batch.id, batch);
    return batch;
  }

  async findBatchById(batchId: string): Promise<QrBatchRecord | undefined> {
    return this.batches.get(batchId);
  }

  async updateBatchStatus(input: { batchId: string; status: PrintBatchStatus }): Promise<QrBatchRecord> {
    const existing = this.batches.get(input.batchId);

    if (!existing) {
      throw new Error(`QR batch not found: ${input.batchId}`);
    }

    const updated: QrBatchRecord = {
      ...existing,
      status: input.status
    };
    this.batches.set(updated.id, updated);
    return updated;
  }

  async saveCode(input: SaveQrCodeInput): Promise<QrCodeRecord> {
    const id = input.id ?? `qr_${++this.sequence}`;
    const record: QrCodeRecord = { ...input, id };
    this.codes.set(id, record);
    this.publicCodeIndex.set(record.publicCode, id);
    return record;
  }

  async findByPublicCode(publicCode: string): Promise<QrCodeRecord | undefined> {
    const id = this.publicCodeIndex.get(publicCode);
    return id ? this.codes.get(id) : undefined;
  }

  async findCodesByBatchId(batchId: string): Promise<QrCodeRecord[]> {
    return Array.from(this.codes.values()).filter((code) => code.batchId === batchId);
  }

  async updateStatus(input: { qrCodeId: string; status: QrStatus; activatedAt?: Date }): Promise<QrCodeRecord> {
    const existing = this.codes.get(input.qrCodeId);

    if (!existing) {
      throw new Error(`QR code not found: ${input.qrCodeId}`);
    }

    const updated: QrCodeRecord = {
      ...existing,
      status: input.status,
      activatedAt: input.activatedAt ?? existing.activatedAt
    };
    this.codes.set(updated.id, updated);
    return updated;
  }

  async appendStatusLog(
    input: Omit<QrStatusLogRecord, 'id' | 'createdAt'> & { createdAt?: Date }
  ): Promise<QrStatusLogRecord> {
    const log: QrStatusLogRecord = {
      ...input,
      id: `qrsl_${++this.sequence}`,
      createdAt: input.createdAt ?? new Date()
    };
    this.statusLogs.push(log);
    return log;
  }

  allStatusLogs(): readonly QrStatusLogRecord[] {
    return this.statusLogs;
  }
}
