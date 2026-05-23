import { Controller, Get, Inject, Param, Req, UseGuards } from '@nestjs/common';
import { QrCoreService } from '@ivs/qr-core';
import type { PublicVerifyResponse } from '@ivs/shared-types';
import { QrStatus } from '@ivs/shared-types';
import type { Request } from 'express';
import { SCAN_FREQUENCY_RULE_CODE, ScanFrequencyAnomalyService } from '../scan/scan-frequency-anomaly.service';
import { ScanService } from '../scan/scan.service';
import { QR_CORE_SERVICE } from './qr-core.tokens';
import { VerifyRateLimitGuard } from './verify-rate-limit.guard';

@Controller('/v1/verify')
export class VerifyController {
  constructor(
    @Inject(QR_CORE_SERVICE) private readonly qrCoreService: QrCoreService,
    private readonly scanService: ScanService,
    private readonly scanFrequencyAnomalyService: ScanFrequencyAnomalyService
  ) {}

  @Get(':publicCode')
  @UseGuards(VerifyRateLimitGuard)
  async verify(@Param('publicCode') publicCode: string, @Req() request: Request): Promise<PublicVerifyResponse> {
    const verification = await this.qrCoreService.verifyQrCodeDetailed(publicCode);
    let finalResponse = verification.response;
    let finalStatus = verification.qrStatus;
    let riskEvent:
      | {
          ruleCode: string;
          severity: string;
          message: string;
          metadata: Record<string, unknown>;
        }
      | undefined;

    if (verification.qrCodeId && isFrequencyCheckEligible(verification.qrStatus)) {
      const windowSeconds = this.scanFrequencyAnomalyService.getWindowSeconds();
      const maxScans = this.scanFrequencyAnomalyService.getMaxScans();
      const previousCount = await this.scanService.countRecentScans(publicCode, windowSeconds);
      const count = previousCount + 1;
      const anomaly = this.scanFrequencyAnomalyService.evaluate({ count, maxScans, windowSeconds });

      if (anomaly.anomalous) {
        const suspectQr = await this.qrCoreService.markSuspect(
          publicCode,
          'system:anti-clone',
          'QR code scan frequency exceeded threshold'
        );
        finalResponse = this.qrCoreService.toPublicVerifyResponse(suspectQr);
        finalStatus = suspectQr.status;
        riskEvent = {
          ruleCode: SCAN_FREQUENCY_RULE_CODE,
          severity: 'MEDIUM',
          message: 'QR code scan frequency exceeded the configured threshold.',
          metadata: {
            publicCode,
            count,
            maxScans,
            windowSeconds
          }
        };
      }
    }

    const scanLog = await this.scanService.recordVerifyScan({
      request,
      result: finalResponse.result,
      qrCodeId: verification.qrCodeId,
      publicCode,
      qrStatus: finalStatus
    });

    if (riskEvent) {
      await this.scanService.recordRiskEvent({ scanLogId: scanLog.id, ...riskEvent });
    }

    return finalResponse;
  }
}

function isFrequencyCheckEligible(status: QrStatus | undefined): boolean {
  return status === QrStatus.ACTIVATED || status === QrStatus.GENUINE;
}
