import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';

export const EKYC_PROVIDER = 'EKYC_PROVIDER';

export const VNPT_OFFICIAL_API_PATHS = [
  '/file-service/v1/addFile',
  '/ai/v1/classify/id',
  '/ai/v1/card/liveness',
  '/ai/v1/ocr/id/front',
  '/ai/v1/ocr/id/back',
  '/ai/v1/ocr/id',
  '/ai/v1/face/compare',
  '/ai/v1/face/liveness',
  '/ai/v1/face/mask',
  '/face-service/face/add',
  '/face-service/face/verify',
  '/face-service/face/search',
  '/face-service/face/search-k',
  // VNPT Web SDK 3.2.1 paths
  '/ai/v1/web/card/liveness',
  '/ai/v1/web/face/liveness-3d',
  '/ai/v1/web/face/mask',
  '/ai/v1/web/face/compare',
  '/ai/v1/web/ocr/id',
  '/ai/v1/web/ocr/id/front'
] as const;

export type VnptOfficialApiPath = (typeof VNPT_OFFICIAL_API_PATHS)[number];

export interface EKycResult {
  verified: boolean;
  riskScore: number;
  checks: Record<string, boolean>;
  providerReference: string;
  rawResponse: {
    redacted: true;
    provider: string;
    reference: string;
  };
}

export interface EKycProvider {
  verify(input: {
    sellerId: string;
    legalName?: string;
    taxCode?: string;
    documentTypes: string[];
  }): Promise<EKycResult>;
  createSession(input: EKycSessionInput): Promise<EKycSessionResult>;
  parseWebhook(payload: unknown): EKycWebhookResult;
}

@Injectable()
export class MockEKycProvider implements EKycProvider {
  async verify(input: {
    sellerId: string;
    legalName?: string;
    taxCode?: string;
    documentTypes: string[];
  }): Promise<EKycResult> {
    const hasIdentityDocument = input.documentTypes.length > 0;
    const hasProfileName = Boolean(input.legalName);
    const verified = hasIdentityDocument && hasProfileName;

    return {
      verified,
      riskScore: verified ? 18 : 72,
      checks: {
        profileNamePresent: hasProfileName,
        documentMetadataPresent: hasIdentityDocument,
        biometricRawDataStored: false,
        sensitiveRawResponseRedacted: true,
        businessRegistryMocked: Boolean(input.taxCode)
      },
      providerReference: `mock-ekyc-${input.sellerId}`,
      rawResponse: {
        redacted: true,
        provider: 'mock-ekyc',
        reference: `mock-ekyc-${input.sellerId}`
      }
    };
  }

  async createSession(input: EKycSessionInput): Promise<EKycSessionResult> {
    return {
      provider: 'mock-ekyc',
      sessionId: `mock-session-${input.kycCaseId}`,
      sessionUrl: `${input.returnUrl}?mockSessionId=${input.kycCaseId}`,
      providerReference: `mock-session-${input.kycCaseId}`,
      rawResponse: {
        redacted: true,
        provider: 'mock-ekyc',
        reference: `mock-session-${input.kycCaseId}`
      }
    };
  }

  parseWebhook(payload: unknown): EKycWebhookResult {
    const data = asRecord(payload);
    const sessionId = pickString(data, ['sessionId', 'session_id']);
    return {
      eventId: pickString(data, ['eventId', 'event_id']),
      sellerId: pickString(data, ['sellerId', 'seller_id']),
      sessionId,
      providerReference: pickString(data, ['providerReference', 'provider_reference', 'transactionId', 'transaction_id']) ?? sessionId,
      status: normalizeWebhookStatus(pickString(data, ['status', 'result', 'decision', 'verificationStatus'])),
      riskScore: pickNumber(data, ['riskScore', 'risk_score']),
      reason: pickString(data, ['reason', 'message']),
      checks: pickRecord(data, ['checks']),
      rawResponse: {
        redacted: true,
        provider: 'mock-ekyc',
        reference: sessionId ?? 'mock-webhook'
      }
    };
  }
}

export interface EKycSessionInput {
  sellerId: string;
  kycCaseId: string;
  legalName?: string;
  taxCode?: string;
  callbackUrl: string;
  returnUrl: string;
}

export interface EKycSessionResult {
  provider: string;
  sessionId: string;
  sessionUrl?: string;
  expiresAt?: string;
  providerReference: string;
  sdkAvailable?: boolean;
  unavailableReason?: string;
  sdkConfig?: {
    backendUrl: string;
    tokenId: string;
    tokenKey: string;
    accessToken: string;
    language: 'vi' | 'en';
    flowType: 'DOCUMENT';
    typeDocument: number;
    listItem: number[];
    useWebcam: boolean;
    useUpload: boolean;
    showResult: boolean;
    showHelp: boolean;
    showTrademark: boolean;
    checkLivenessCard: boolean;
    checkLivenessFace: boolean;
    checkMaskedFace: boolean;
    compareFace: boolean;
    advanceLivenessFace: boolean;
  };
  rawResponse: {
    redacted: true;
    provider: string;
    reference: string;
  };
}

export type EKycWebhookStatus = 'VERIFIED' | 'REJECTED' | 'NEED_MORE_INFO' | 'PENDING' | 'TECHNICAL_ERROR';

export interface EKycWebhookResult {
  eventId?: string;
  sellerId?: string;
  sessionId?: string;
  providerReference?: string;
  status: EKycWebhookStatus;
  riskScore?: number;
  reason?: string;
  checks?: Record<string, unknown>;
  rawResponse: {
    redacted: true;
    provider: string;
    reference: string;
  };
}

@Injectable()
export class VnptEKycProvider implements EKycProvider {
  async verify(): Promise<EKycResult> {
    throw new ServiceUnavailableException(
      'VNPT eKYC API flow requires document and face images; SDK-Web session flow is not available from the uploaded API document.'
    );
  }

  async createSession(input: EKycSessionInput): Promise<EKycSessionResult> {
    const config = getVnptConfig();
    this.buildAuthHeaders(config);
    const sessionId = `ivs-vnpt-orchestration-${input.kycCaseId}`;

    if (process.env.VNPT_EKYC_SDK_WEB_ENABLED === 'true') {
      return {
        provider: 'vnpt',
        sessionId,
        providerReference: sessionId,
        expiresAt: new Date(Date.now() + 10 * 60 * 1000).toISOString(),
        sdkAvailable: true,
        sdkConfig: {
          backendUrl: process.env.VNPT_EKYC_SDK_PROXY_URL || `${process.env.IVS_API_PUBLIC_URL || 'https://api.acfmart.vn'}/v1/sellers/me/kyc/vnpt/sdk-proxy`,
          tokenId: config.tokenId,
          tokenKey: config.tokenKey,
          accessToken: config.accessToken,
          language: 'vi',
          flowType: 'DOCUMENT',
          typeDocument: 99,
          listItem: [-1, 5, 6, 7, 9],
          useWebcam: true,
          useUpload: false,
          showResult: true,
          showHelp: true,
          showTrademark: false,
          checkLivenessCard: true,
          checkLivenessFace: true,
          checkMaskedFace: true,
          compareFace: true,
          advanceLivenessFace: true
        },
        rawResponse: {
          redacted: true,
          provider: 'vnpt',
          reference: sessionId
        }
      };
    }

    const unavailableReason =
      'VNPT uploaded API document defines server-side image/OCR/face endpoints, not SDK-Web /sessions or redirect URL.';

    return {
      provider: 'vnpt',
      sessionId,
      providerReference: sessionId,
      sdkAvailable: false,
      unavailableReason,
      rawResponse: {
        redacted: true,
        provider: 'vnpt',
        reference: sessionId
      }
    };
  }

  async callOfficialApi(path: VnptOfficialApiPath, body: unknown): Promise<unknown> {
    const config = getVnptConfig();
    const response = await fetch(`${config.baseUrl}${path}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...this.buildAuthHeaders(config)
      },
      body: JSON.stringify(body)
    });

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }

    if (!response.ok) {
      throw new BadGatewayException({
        message: 'VNPT eKYC official API call failed',
        provider: 'vnpt',
        endpoint: path,
        statusCode: response.status
      });
    }

    return payload;
  }

  parseWebhook(payload: unknown): EKycWebhookResult {
    const data = nestedData(payload);
    const sessionId = pickString(data, ['sessionId', 'session_id', 'id']);
    const providerReference =
      pickString(data, ['providerReference', 'provider_reference', 'transactionId', 'transaction_id', 'referenceId']) ??
      sessionId;

    return {
      eventId: pickString(data, ['eventId', 'event_id', 'webhookId', 'webhook_id']),
      sellerId: pickString(data, ['sellerId', 'seller_id', 'customerId', 'customer_id']),
      sessionId,
      providerReference,
      status: normalizeWebhookStatus(pickString(data, ['status', 'result', 'decision', 'verificationStatus'])),
      riskScore: pickNumber(data, ['riskScore', 'risk_score', 'score']),
      reason: pickString(data, ['reason', 'message', 'errorMessage', 'error_message']),
      checks: pickRecord(data, ['checks', 'verificationChecks']),
      rawResponse: {
        redacted: true,
        provider: 'vnpt',
        reference: providerReference ?? 'vnpt-webhook'
      }
    };
  }

  private buildAuthHeaders(config: VnptConfig): Record<string, string> {
    return stripUndefinedStringValues({
      Authorization: `Bearer ${config.accessToken}`,
      'Token-id': config.tokenId,
      'Token-key': config.tokenKey
    });
  }
}

interface VnptConfig {
  baseUrl: string;
  tokenId: string;
  tokenKey: string;
  accessToken: string;
}

function getVnptConfig(): VnptConfig {
  const baseUrl = process.env.VNPT_EKYC_API_BASE_URL?.replace(/\/+$/, '');
  const tokenId = firstText(process.env.VNPT_EKYC_TOKEN_ID);
  const tokenKey = firstText(process.env.VNPT_EKYC_TOKEN_KEY);
  const accessToken = firstText(process.env.VNPT_EKYC_ACCESS_TOKEN);

  if (!baseUrl || !tokenId || !tokenKey || !accessToken) {
    throw new ServiceUnavailableException('VNPT eKYC is not fully configured');
  }

  return {
    baseUrl,
    tokenId,
    tokenKey,
    accessToken
  };
}

function firstText(...values: Array<string | undefined>): string | undefined {
  return values.find((value) => typeof value === 'string' && value.trim().length > 0);
}

function stripUndefinedStringValues(input: Record<string, string | undefined>): Record<string, string> {
  return Object.fromEntries(Object.entries(input).filter((entry): entry is [string, string] => Boolean(entry[1])));
}

function nestedData(payload: unknown): Record<string, unknown> {
  const root = asRecord(payload);
  const data = pickRecord(root, ['data', 'result', 'payload']);
  return data ?? root;
}

function asRecord(value: unknown): Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
}

function pickString(record: Record<string, unknown>, keys: string[]): string | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'string' && value.trim().length > 0) {
      return value;
    }
  }

  return undefined;
}

function pickNumber(record: Record<string, unknown>, keys: string[]): number | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'number' && Number.isFinite(value)) {
      return value;
    }
    if (typeof value === 'string' && value.trim().length > 0) {
      const parsed = Number(value);
      if (Number.isFinite(parsed)) {
        return parsed;
      }
    }
  }

  return undefined;
}

function pickRecord(record: Record<string, unknown>, keys: string[]): Record<string, unknown> | undefined {
  for (const key of keys) {
    const value = record[key];
    if (typeof value === 'object' && value !== null && !Array.isArray(value)) {
      return value as Record<string, unknown>;
    }
  }

  return undefined;
}

function normalizeWebhookStatus(value: string | undefined): EKycWebhookStatus {
  const normalized = value?.trim().toLowerCase();

  if (['verified', 'approved', 'success', 'passed', 'pass'].includes(normalized ?? '')) {
    return 'VERIFIED';
  }
  if (['rejected', 'failed', 'fail', 'not_verified', 'not-verified'].includes(normalized ?? '')) {
    return 'REJECTED';
  }
  if (['need_more_info', 'needs_more_info', 'need-more-info', 'incomplete'].includes(normalized ?? '')) {
    return 'NEED_MORE_INFO';
  }
  if (['error', 'technical_error', 'technical-error', 'timeout'].includes(normalized ?? '')) {
    return 'TECHNICAL_ERROR';
  }

  return 'PENDING';
}
