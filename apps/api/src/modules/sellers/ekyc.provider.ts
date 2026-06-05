import { BadGatewayException, Injectable, ServiceUnavailableException } from '@nestjs/common';

export const EKYC_PROVIDER = 'EKYC_PROVIDER';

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
  sessionUrl: string;
  expiresAt?: string;
  providerReference: string;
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
  private cachedAccessToken?: {
    value: string;
    expiresAtMs: number;
  };

  async verify(): Promise<EKycResult> {
    throw new ServiceUnavailableException('VNPT eKYC verification is asynchronous; create a VNPT session instead.');
  }

  async createSession(input: EKycSessionInput): Promise<EKycSessionResult> {
    const config = getVnptConfig();
    const authHeaders = await this.buildAuthHeaders(config);
    const response = await fetch(`${config.baseUrl}/sessions`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        ...authHeaders
      },
      body: JSON.stringify({
        sellerId: input.sellerId,
        referenceId: input.kycCaseId,
        legalName: input.legalName,
        taxCode: input.taxCode,
        callbackUrl: input.callbackUrl,
        returnUrl: input.returnUrl
      })
    });

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }

    if (!response.ok) {
      throw new BadGatewayException({
        message: 'VNPT eKYC session creation failed',
        provider: 'vnpt',
        statusCode: response.status
      });
    }

    const data = nestedData(payload);
    const sessionId = pickString(data, ['sessionId', 'session_id', 'id']);
    const sessionUrl = pickString(data, ['sessionUrl', 'session_url', 'redirectUrl', 'redirect_url', 'url', 'webUrl']);
    const providerReference =
      pickString(data, ['providerReference', 'provider_reference', 'transactionId', 'transaction_id', 'referenceId']) ??
      sessionId;

    if (!sessionId || !sessionUrl || !providerReference) {
      throw new BadGatewayException('VNPT eKYC session response is missing required session fields');
    }

    return {
      provider: 'vnpt',
      sessionId,
      sessionUrl,
      expiresAt: pickString(data, ['expiresAt', 'expires_at', 'expiredAt', 'expired_at']),
      providerReference,
      rawResponse: {
        redacted: true,
        provider: 'vnpt',
        reference: providerReference
      }
    };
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

  private async buildAuthHeaders(config: VnptConfig): Promise<Record<string, string>> {
    const accessToken = await this.getAccessToken(config);
    return stripUndefinedStringValues({
      authorization: `Bearer ${accessToken}`,
      'token-id': config.tokenId,
      'x-token-id': config.tokenId
    });
  }

  private async getAccessToken(config: VnptConfig): Promise<string> {
    if (config.authMode === 'STATIC_ACCESS_TOKEN_TEST') {
      if (!config.staticAccessToken) {
        throw new ServiceUnavailableException('VNPT static access token test mode is missing access token');
      }
      return config.staticAccessToken;
    }

    const now = Date.now();
    if (this.cachedAccessToken && this.cachedAccessToken.expiresAtMs - 60_000 > now) {
      return this.cachedAccessToken.value;
    }

    const tokenId = config.tokenId;
    const tokenKey = config.tokenKey;
    if (!tokenId || !tokenKey) {
      throw new ServiceUnavailableException('VNPT eKYC token credentials are not fully configured');
    }

    const response = await fetch(`${config.baseUrl}/auth/token`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'token-id': tokenId,
        'x-token-id': tokenId
      },
      body: JSON.stringify({
        tokenId,
        tokenKey
      })
    });

    let payload: unknown;
    try {
      payload = await response.json();
    } catch {
      payload = {};
    }

    if (!response.ok) {
      throw new BadGatewayException({
        message: 'VNPT eKYC access token acquisition failed',
        provider: 'vnpt',
        statusCode: response.status
      });
    }

    const data = nestedData(payload);
    const accessToken = pickString(data, ['accessToken', 'access_token', 'token']);
    if (!accessToken) {
      throw new BadGatewayException('VNPT eKYC access token response is missing token');
    }

    this.cachedAccessToken = {
      value: accessToken,
      expiresAtMs: resolveAccessTokenExpiryMs(data, now)
    };

    return accessToken;
  }
}

type VnptAuthMode = 'TOKEN_LEVEL_1' | 'STATIC_ACCESS_TOKEN_TEST';

interface VnptConfig {
  authMode: VnptAuthMode;
  baseUrl: string;
  tokenId?: string;
  tokenKey?: string;
  staticAccessToken?: string;
}

function getVnptConfig(): VnptConfig {
  const baseUrl = process.env.VNPT_EKYC_API_BASE_URL?.replace(/\/+$/, '');
  const tokenId = firstText(process.env.VNPT_EKYC_TOKEN_ID, process.env.VNPT_EKYC_CLIENT_ID);
  const tokenKey = firstText(process.env.VNPT_EKYC_TOKEN_KEY, process.env.VNPT_EKYC_CLIENT_SECRET);
  const authMode = normalizeAuthMode(process.env.VNPT_EKYC_AUTH_MODE);

  if (!baseUrl) {
    throw new ServiceUnavailableException('VNPT eKYC is not fully configured');
  }

  if (authMode === 'TOKEN_LEVEL_1' && (!tokenId || !tokenKey)) {
    throw new ServiceUnavailableException('VNPT eKYC is not fully configured');
  }

  if (authMode === 'STATIC_ACCESS_TOKEN_TEST' && !process.env.VNPT_EKYC_ACCESS_TOKEN) {
    throw new ServiceUnavailableException('VNPT eKYC is not fully configured');
  }

  return {
    authMode,
    baseUrl,
    tokenId,
    tokenKey,
    staticAccessToken: process.env.VNPT_EKYC_ACCESS_TOKEN
  };
}

function normalizeAuthMode(value: string | undefined): VnptAuthMode {
  if (value === 'STATIC_ACCESS_TOKEN_TEST') {
    return 'STATIC_ACCESS_TOKEN_TEST';
  }

  return 'TOKEN_LEVEL_1';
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

function resolveAccessTokenExpiryMs(data: Record<string, unknown>, nowMs: number): number {
  const expiresAt = pickString(data, ['expiresAt', 'expires_at', 'expiredAt', 'expired_at']);
  if (expiresAt) {
    const parsed = Date.parse(expiresAt);
    if (Number.isFinite(parsed)) {
      return parsed;
    }
  }

  const expiresIn = pickNumber(data, ['expiresIn', 'expires_in']);
  if (expiresIn && expiresIn > 0) {
    return nowMs + expiresIn * 1000;
  }

  return nowMs + 8 * 60 * 60 * 1000;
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
