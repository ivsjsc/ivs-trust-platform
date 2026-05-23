import { createHash } from 'crypto';
import { Inject, Injectable } from '@nestjs/common';
import { QrStatus, type PublicVerifyResult } from '@ivs/shared-types';
import type { Request } from 'express';
import { sanitizeRequestContext } from './request-sanitizer';
import { SCAN_LOG_REPOSITORY, ScanLogRecord, ScanLogRepository, ScanRiskEventRecord } from './scan.repository';

@Injectable()
export class ScanService {
  constructor(@Inject(SCAN_LOG_REPOSITORY) private readonly scanLogRepository: ScanLogRepository) {}

  async recordVerifyScan(input: {
    request: Request;
    result: PublicVerifyResult;
    qrCodeId?: string;
    publicCode?: string;
    qrStatus?: QrStatus;
  }): Promise<ScanLogRecord> {
    const context = sanitizeRequestContext(input.request);

    return this.scanLogRepository.append({
      qrCodeId: input.qrCodeId,
      publicCode: input.publicCode,
      result: input.result,
      qrStatus: input.qrStatus,
      ipHash: hashForPrivacy(context.ipAddress),
      deviceFingerprintHash: hashForPrivacy(context.deviceFingerprintSource),
      userAgent: context.userAgent,
      userId: context.userId,
      gps: context.gps,
      scannedAt: new Date()
    });
  }

  async countRecentScans(publicCode: string, windowSeconds: number, now = new Date()): Promise<number> {
    return this.scanLogRepository.countRecentByPublicCode({
      publicCode,
      since: new Date(now.getTime() - windowSeconds * 1000)
    });
  }

  async recordRiskEvent(input: {
    scanLogId: string;
    qrCodeId?: string;
    ruleCode: string;
    severity: string;
    message: string;
    dedupeKey?: string;
    metadata?: Record<string, unknown>;
  }): Promise<ScanRiskEventRecord> {
    return this.scanLogRepository.appendRiskEvent(input);
  }
}

function hashForPrivacy(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}
