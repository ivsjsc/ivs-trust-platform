import { Inject, Injectable } from '@nestjs/common';
import type { PublicVerifyResult } from '@ivs/shared-types';
import type { Request } from 'express';
import { sanitizeRequestContext } from './request-sanitizer';
import { SCAN_LOG_REPOSITORY, ScanLogRepository } from './scan.repository';

@Injectable()
export class ScanService {
  constructor(@Inject(SCAN_LOG_REPOSITORY) private readonly scanLogRepository: ScanLogRepository) {}

  async recordVerifyScan(input: {
    request: Request;
    result: PublicVerifyResult;
    publicCode?: string;
  }): Promise<void> {
    const context = sanitizeRequestContext(input.request);

    await this.scanLogRepository.append({
      publicCode: input.publicCode,
      result: input.result,
      ipAddress: context.ipAddress,
      userAgent: context.userAgent,
      userId: context.userId,
      gps: context.gps,
      scannedAt: new Date()
    });
  }
}
