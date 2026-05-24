import { Controller, Get, Inject, Param, Req, UseGuards } from '@nestjs/common';
import { QrCoreService } from '@ivs/qr-core';
import type { PublicVerifyResponse } from '@ivs/shared-types';
import { QrStatus } from '@ivs/shared-types';
import { Public } from '@ivs/auth-core';
import type { Request } from 'express';
import { AntiCloneScanCounterService } from '../scan/anti-clone-scan-counter.service';
import { SCAN_FREQUENCY_RULE_CODE } from '../scan/scan-frequency-anomaly.service';
import { ScanService } from '../scan/scan.service';
import { QR_CORE_SERVICE } from './qr-core.tokens';
import { VerifyRateLimitGuard } from './verify-rate-limit.guard';

@Controller('/v1/verify')
@Public()
export class VerifyController {
  constructor(
    @Inject(QR_CORE_SERVICE) private readonly qrCoreService: QrCoreService,
    private readonly scanService: ScanService,
    private readonly antiCloneScanCounterService: AntiCloneScanCounterService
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
          qrCodeId: string;
          dedupeKey: string;
          metadata: Record<string, unknown>;
        }
      | undefined;

    if (verification.qrCodeId && isFrequencyCheckEligible(verification.qrStatus)) {
      const antiCloneResult = await this.antiCloneScanCounterService.recordScan({
        publicCode,
        qrCodeId: verification.qrCodeId
      });

      if (antiCloneResult.exceeded && antiCloneResult.lockAcquired) {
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
            count: antiCloneResult.count,
            maxScans: antiCloneResult.maxScans,
            windowSeconds: antiCloneResult.windowSeconds,
            windowStart: antiCloneResult.windowStart
          },
          qrCodeId: verification.qrCodeId,
          dedupeKey: antiCloneResult.dedupeKey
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
