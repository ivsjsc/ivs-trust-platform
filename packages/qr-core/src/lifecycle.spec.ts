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
});
