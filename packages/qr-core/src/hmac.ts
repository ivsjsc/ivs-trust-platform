import { createHmac, timingSafeEqual } from 'crypto';
import { canonicalJson } from '@ivs/common';

export const QR_TOKEN_PREFIX = 'ivs1';
export const QR_PAYLOAD_VERSION = '1';
export type QrHmacAlgorithm = 'HMAC-SHA256';

export interface HmacKeyProvider {
  getActiveKid(): string;
  getSecret(kid: string): string | undefined;
  getAlgorithm(): QrHmacAlgorithm;
}

export interface QrPayloadV1 {
  version: typeof QR_PAYLOAD_VERSION;
  kid: string;
  publicCode: string;
  productHash: string;
  issuedAt: string;
}

export interface UnsignedQrPayloadV1 extends Omit<QrPayloadV1, 'kid'> {
  kid?: string;
}

export interface SignedQrPayload {
  payload: QrPayloadV1;
  signature: string;
  token: string;
}

export interface QrSignatureVerification {
  valid: boolean;
  payload?: QrPayloadV1;
  reason?: string;
}

export class StaticHmacKeyProvider implements HmacKeyProvider {
  constructor(
    private readonly keys: Record<string, string>,
    private readonly activeKid: string,
    private readonly algorithm: QrHmacAlgorithm = 'HMAC-SHA256'
  ) {}

  getActiveKid(): string {
    return this.activeKid;
  }

  getSecret(kid: string): string | undefined {
    return this.keys[kid];
  }

  getAlgorithm(): QrHmacAlgorithm {
    return this.algorithm;
  }
}

export class EnvHmacKeyProvider implements HmacKeyProvider {
  private readonly keys: Record<string, string>;
  private readonly activeKid: string;
  private readonly algorithm: QrHmacAlgorithm;

  constructor(env: NodeJS.ProcessEnv = process.env) {
    this.keys = parseKeyMap(env.QR_HMAC_KEYS);
    this.activeKid = env.QR_HMAC_ACTIVE_KID ?? '';
    this.algorithm = parseAlgorithm(env.QR_HMAC_ALGORITHM);

    if (!this.activeKid) {
      throw new Error('QR_HMAC_ACTIVE_KID is required');
    }

    if (!this.keys[this.activeKid]) {
      throw new Error('QR_HMAC_ACTIVE_KID must exist in QR_HMAC_KEYS');
    }
  }

  getActiveKid(): string {
    return this.activeKid;
  }

  getSecret(kid: string): string | undefined {
    return this.keys[kid];
  }

  getAlgorithm(): QrHmacAlgorithm {
    return this.algorithm;
  }
}

export function signQrPayload(payload: UnsignedQrPayloadV1, keyProvider: HmacKeyProvider): SignedQrPayload {
  assertSupportedAlgorithm(keyProvider);
  const kid = payload.kid ?? keyProvider.getActiveKid();
  const secret = keyProvider.getSecret(kid);

  if (!secret) {
    throw new Error(`No HMAC secret configured for kid ${kid}`);
  }

  const payloadToSign: QrPayloadV1 = {
    ...payload,
    kid,
    version: QR_PAYLOAD_VERSION
  };
  const signature = computeSignature(payloadToSign, secret);

  return {
    payload: payloadToSign,
    signature,
    token: encodeQrToken(payloadToSign, signature)
  };
}

export function verifyQrSignature(token: string, keyProvider: HmacKeyProvider): QrSignatureVerification {
  try {
    assertSupportedAlgorithm(keyProvider);
    const decoded = decodeQrToken(token);
    return verifyQrPayloadSignature(decoded.payload, decoded.signature, keyProvider);
  } catch (error) {
    return { valid: false, reason: error instanceof Error ? error.message : 'Invalid QR token' };
  }
}

export function verifyQrPayloadSignature(
  payload: QrPayloadV1,
  signature: string,
  keyProvider: HmacKeyProvider
): QrSignatureVerification {
  try {
    assertSupportedAlgorithm(keyProvider);

    if (payload.version !== QR_PAYLOAD_VERSION) {
      return { valid: false, reason: 'Unsupported QR payload version' };
    }

    const secret = keyProvider.getSecret(payload.kid);

    if (!secret) {
      return { valid: false, reason: 'Unknown HMAC key id' };
    }

    const expected = computeSignature(payload, secret);
    const provided = Buffer.from(signature, 'base64url');
    const expectedBuffer = Buffer.from(expected, 'base64url');

    if (provided.length !== expectedBuffer.length || !timingSafeEqual(provided, expectedBuffer)) {
      return { valid: false, reason: 'Invalid QR signature' };
    }

    return { valid: true, payload };
  } catch (error) {
    return { valid: false, reason: error instanceof Error ? error.message : 'Invalid QR signature' };
  }
}

export function encodeQrToken(payload: QrPayloadV1, signature: string): string {
  const payloadSegment = Buffer.from(canonicalJson(payload), 'utf8').toString('base64url');
  return `${QR_TOKEN_PREFIX}.${payloadSegment}.${signature}`;
}

export function decodeQrToken(token: string): { payload: QrPayloadV1; signature: string } {
  const [prefix, payloadSegment, signature] = token.split('.');

  if (prefix !== QR_TOKEN_PREFIX || !payloadSegment || !signature) {
    throw new Error('Invalid QR token format');
  }

  const payload = JSON.parse(Buffer.from(payloadSegment, 'base64url').toString('utf8')) as QrPayloadV1;

  if (payload.version !== QR_PAYLOAD_VERSION) {
    throw new Error('Unsupported QR payload version');
  }

  if (!payload.kid || !payload.publicCode || !payload.productHash || !payload.issuedAt) {
    throw new Error('QR payload is missing required fields');
  }

  return { payload, signature };
}

function computeSignature(payload: QrPayloadV1, secret: string): string {
  return createHmac('sha256', secret).update(canonicalJson(payload), 'utf8').digest('base64url');
}

function parseKeyMap(value?: string): Record<string, string> {
  if (!value) {
    throw new Error('QR_HMAC_KEYS is required');
  }

  const parsed = JSON.parse(value) as Record<string, string>;

  if (!parsed || typeof parsed !== 'object' || Object.keys(parsed).length === 0) {
    throw new Error('QR_HMAC_KEYS must be a non-empty JSON object');
  }

  return parsed;
}

function parseAlgorithm(value?: string): QrHmacAlgorithm {
  if (!value || value === 'HMAC-SHA256') {
    return 'HMAC-SHA256';
  }

  throw new Error(`Unsupported QR_HMAC_ALGORITHM: ${value}`);
}

function assertSupportedAlgorithm(keyProvider: HmacKeyProvider): void {
  if (keyProvider.getAlgorithm() !== 'HMAC-SHA256') {
    throw new Error('Only HMAC-SHA256 is supported');
  }
}
