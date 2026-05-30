import { InMemoryAuditLogger } from '@ivs/audit-core';
import { QrStatus } from '@ivs/shared-types';
import { MockBlockchainAnchoringAdapter } from './blockchain-anchoring.adapter';
import { assertQrStatusTransition, canTransitionQrStatus } from './lifecycle';
import { QrCoreService } from './qr-core.service';
import { InMemoryQrRepository } from './repositories';
import { StaticHmacKeyProvider } from './hmac';

describe('QR status lifecycle', () => {
  it('allows the expected happy path', () => {
    expect(canTransitionQrStatus(QrStatus.CREATED, QrStatus.PENDING_PRINT)).toBe(true);
    expect(canTransitionQrStatus(QrStatus.PENDING_PRINT, QrStatus.PRINTED)).toBe(true);
    expect(canTransitionQrStatus(QrStatus.PRINTED, QrStatus.ACTIVATED)).toBe(true);
    expect(canTransitionQrStatus(QrStatus.ACTIVATED, QrStatus.GENUINE)).toBe(true);
  });

  it('rejects invalid direct transitions', () => {
    expect(() => assertQrStatusTransition(QrStatus.PRINTED, QrStatus.GENUINE)).toThrow(
      'Invalid QR status transition: PRINTED -> GENUINE'
    );
  });

  it('rejects invalid service-level transitions before writing logs', async () => {
    const repository = new InMemoryQrRepository();
    const auditLogger = new InMemoryAuditLogger();
    const service = new QrCoreService(repository, new StaticHmacKeyProvider({ v1: 'secret' }, 'v1'), auditLogger);
    const qrCode = await service.createQrCode({
      productId: 'product_invalid_transition',
      skuId: 'sku_invalid_transition',
      batchId: 'batch_invalid_transition',
      serialNo: 'serial_invalid_transition',
      sellerId: 'seller_invalid_transition',
      createdTimestamp: '2026-01-01T00:00:00.000Z'
    });

    await expect(service.activateQrCode(qrCode.publicCode, 'admin_1')).rejects.toThrow(
      'Invalid QR status transition: CREATED -> ACTIVATED'
    );
    expect(repository.allStatusLogs().filter((log) => log.qrCodeId === qrCode.id)).toHaveLength(1);
  });

  it('writes audit and status logs for status changes', async () => {
    const repository = new InMemoryQrRepository();
    const auditLogger = new InMemoryAuditLogger();
    const service = new QrCoreService(
      repository,
      new StaticHmacKeyProvider({ v1: 'secret' }, 'v1'),
      auditLogger,
      new MockBlockchainAnchoringAdapter()
    );
    const qrCode = await service.createQrCode({
      productId: 'product_1',
      skuId: 'sku_1',
      batchId: 'batch_1',
      serialNo: 'serial_1',
      sellerId: 'seller_1',
      createdTimestamp: '2026-01-01T00:00:00.000Z'
    });

    await service.markPendingPrint(qrCode.publicCode, 'admin_1');
    await service.markPrinted(qrCode.publicCode, 'admin_1');
    await service.activateQrCode(qrCode.publicCode, 'admin_1');

    expect(repository.allStatusLogs().some((log) => log.toStatus === QrStatus.ACTIVATED)).toBe(true);
    expect(auditLogger.all().some((entry) => entry.action === 'QR_STATUS_CHANGED')).toBe(true);
  });

  it('applies batch lifecycle operations to every QR code and writes audit logs', async () => {
    const repository = new InMemoryQrRepository();
    const auditLogger = new InMemoryAuditLogger();
    const service = new QrCoreService(repository, new StaticHmacKeyProvider({ v1: 'secret' }, 'v1'), auditLogger);
    const batch = await service.createQrBatch({
      productId: 'product_batch',
      skuId: 'sku_batch',
      sellerId: 'seller_batch',
      quantity: 2
    });
    await service.generateQrCodesForBatch({
      batchRecordId: batch.id,
      productId: 'product_batch',
      skuId: 'sku_batch',
      batchId: 'batch_batch',
      sellerId: 'seller_batch',
      serialNos: ['serial_batch_1', 'serial_batch_2'],
      createdTimestamp: new Date('2026-01-01T00:00:00.000Z')
    });

    await service.markBatchPendingPrint(batch.id, 'admin_1');
    await service.markBatchPrinted(batch.id, 'admin_1');
    await service.activateBatch(batch.id, 'admin_1');

    const codes = await repository.findCodesByBatchId(batch.id);
    expect(codes.map((code) => code.status)).toEqual([QrStatus.ACTIVATED, QrStatus.ACTIVATED]);
    expect(auditLogger.all().some((entry) => entry.action === 'QR_BATCH_STATUS_CHANGED')).toBe(true);
  });

  it('does not append duplicate status or audit logs for idempotent suspect marking', async () => {
    const repository = new InMemoryQrRepository();
    const auditLogger = new InMemoryAuditLogger();
    const service = new QrCoreService(repository, new StaticHmacKeyProvider({ v1: 'secret' }, 'v1'), auditLogger);
    const qrCode = await service.createQrCode({
      productId: 'product_suspect',
      skuId: 'sku_suspect',
      batchId: 'batch_suspect',
      serialNo: 'serial_suspect',
      sellerId: 'seller_suspect',
      createdTimestamp: '2026-01-01T00:00:00.000Z'
    });
    await service.markPendingPrint(qrCode.publicCode, 'admin_1');
    await service.markPrinted(qrCode.publicCode, 'admin_1');
    await service.activateQrCode(qrCode.publicCode, 'admin_1');

    await service.markSuspect(qrCode.publicCode, 'system:anti-clone');
    await service.markSuspect(qrCode.publicCode, 'system:anti-clone');

    expect(repository.allStatusLogs().filter((log) => log.toStatus === QrStatus.SUSPECT)).toHaveLength(1);
    expect(auditLogger.all().filter((entry) => entry.after?.status === QrStatus.SUSPECT)).toHaveLength(1);
  });

  it('publishAndActivateBatch walks CREATED codes to ACTIVATED so verify returns GENUINE', async () => {
    const repository = new InMemoryQrRepository();
    const auditLogger = new InMemoryAuditLogger();
    const service = new QrCoreService(repository, new StaticHmacKeyProvider({ v1: 'secret' }, 'v1'), auditLogger);
    const batch = await service.createQrBatch({
      productId: 'product_pub',
      skuId: 'sku_pub',
      sellerId: 'seller_pub',
      quantity: 2
    });
    await service.generateQrCodesForBatch({
      batchRecordId: batch.id,
      productId: 'product_pub',
      skuId: 'sku_pub',
      batchId: batch.id,
      sellerId: 'seller_pub',
      serialNos: ['serial_pub_1', 'serial_pub_2'],
      createdTimestamp: new Date('2026-01-01T00:00:00.000Z')
    });

    const result = await service.publishAndActivateBatch(batch.id, 'seller_user');
    expect(result.activated).toBe(2);
    expect(result.total).toBe(2);

    const codes = await repository.findCodesByBatchId(batch.id);
    expect(codes.map((code) => code.status)).toEqual([QrStatus.ACTIVATED, QrStatus.ACTIVATED]);

    // Lần quét đầu tiên: ACTIVATED -> GENUINE
    const verify = await service.verifyQrCodeDetailed(codes[0].publicCode);
    expect(verify.response.result).toBe('GENUINE');

    // Idempotent: gọi lại không lỗi, vẫn báo đã kích hoạt
    const again = await service.publishAndActivateBatch(batch.id, 'seller_user');
    expect(again.activated).toBe(2);
  });
});
