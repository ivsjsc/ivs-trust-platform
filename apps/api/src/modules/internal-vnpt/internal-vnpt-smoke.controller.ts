import { BadRequestException, Body, Controller, Post, UseGuards } from '@nestjs/common';
import { Public } from '@ivs/auth-core';
import { VnptEKycProvider } from '../sellers/ekyc.provider';
import { InternalVnptKeyGuard } from './internal-vnpt-key.guard';

const OCR_ID_FRONT_PATH = '/ai/v1/ocr/id/front' as const;

interface VnptOcrSmokeBody {
  image?: unknown;
  extra?: unknown;
}

@Controller('/v1/internal/vnpt')
@Public()
@UseGuards(InternalVnptKeyGuard)
export class InternalVnptSmokeController {
  constructor(private readonly vnptProvider: VnptEKycProvider) {}

  @Post('ocr-id-front/smoke')
  async smokeOcrIdFront(@Body() body: VnptOcrSmokeBody) {
    const normalizedBase64 = normalizeImage(body?.image);
    const extra = asRecord(body?.extra);
    const providerBody = {
      ...extra,
      // TODO: Align this payload shape with the official VNPT OCR ID-front document once available in repo.
      image: normalizedBase64
    };

    const rawResponse = await this.vnptProvider.callOfficialApi(OCR_ID_FRONT_PATH, providerBody);
    const rawRecord = asRecord(rawResponse);

    return {
      provider: 'vnpt',
      endpoint: OCR_ID_FRONT_PATH,
      success: true,
      receivedAt: new Date().toISOString(),
      rawResponseRedacted: true,
      summary: {
        hasData: hasResponseData(rawResponse),
        topLevelKeys: Object.keys(rawRecord)
      }
    };
  }
}

function normalizeImage(value: unknown): string {
  if (typeof value !== 'string' || value.trim().length === 0) {
    throw new BadRequestException('image is required');
  }

  const trimmed = value.trim();
  const commaIndex = trimmed.indexOf(',');
  const normalized = trimmed.startsWith('data:') && commaIndex >= 0 ? trimmed.slice(commaIndex + 1).trim() : trimmed;

  if (normalized.length === 0) {
    throw new BadRequestException('image is required');
  }

  // TODO: Enforce a request-size limit after confirming Cloud Run/Nest body-parser limits for internal smoke calls.
  return normalized;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function hasResponseData(value: unknown): boolean {
  if (!value) {
    return false;
  }

  if (Array.isArray(value)) {
    return value.length > 0;
  }

  if (typeof value === 'object') {
    const record = value as Record<string, unknown>;
    const nestedData = record.data;
    if (Array.isArray(nestedData)) {
      return nestedData.length > 0;
    }
    if (typeof nestedData === 'object' && nestedData !== null) {
      return Object.keys(nestedData).length > 0;
    }

    return Object.keys(record).length > 0;
  }

  return true;
}
