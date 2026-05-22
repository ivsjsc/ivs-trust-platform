import { Controller, Get, Inject, Param, Req, UseGuards } from '@nestjs/common';
import { decodeQrToken, QrCoreService } from '@ivs/qr-core';
import type { PublicVerifyResponse } from '@ivs/shared-types';
import type { Request } from 'express';
import { ScanService } from '../scan/scan.service';
import { QR_CORE_SERVICE } from './qr-core.tokens';
import { VerifyRateLimitGuard } from './verify-rate-limit.guard';

@Controller('/v1/verify')
export class VerifyController {
  constructor(
    @Inject(QR_CORE_SERVICE) private readonly qrCoreService: QrCoreService,
    private readonly scanService: ScanService
  ) {}

  @Get(':code')
  @UseGuards(VerifyRateLimitGuard)
  async verify(@Param('code') code: string, @Req() request: Request): Promise<PublicVerifyResponse> {
    const response = await this.qrCoreService.verifyQrCode(code);

    await this.scanService.recordVerifyScan({
      request,
      result: response.result,
      publicCode: tryExtractPublicCode(code)
    });

    return response;
  }
}

function tryExtractPublicCode(code: string): string | undefined {
  try {
    return decodeQrToken(code).payload.publicCode;
  } catch {
    return undefined;
  }
}
