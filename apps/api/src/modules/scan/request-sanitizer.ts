import type { Request } from 'express';

export interface SanitizedRequestContext {
  ipAddress: string;
  userAgent?: string;
  userId?: string;
  deviceFingerprintSource: string;
  gps?: {
    latitude: number;
    longitude: number;
  };
}

export function sanitizeRequestContext(request: Request): SanitizedRequestContext {
  const ipAddress = getClientIp(request);
  const userAgent = sanitizeHeader(request.headers['user-agent']);
  const explicitDeviceFingerprint = sanitizeHeader(request.headers['x-device-fingerprint']);

  return {
    ipAddress,
    userAgent,
    userId: getAuthenticatedUserId(request),
    deviceFingerprintSource: explicitDeviceFingerprint ?? `${ipAddress}:${userAgent ?? 'unknown-user-agent'}`,
    gps: getConsentedGps(request)
  };
}

export function getClientIp(request: Request): string {
  const forwardedFor = sanitizeHeader(request.headers['x-forwarded-for']);

  if (forwardedFor) {
    return forwardedFor.split(',')[0]?.trim() || 'unknown';
  }

  return request.ip || request.socket.remoteAddress || 'unknown';
}

function getAuthenticatedUserId(request: Request): string | undefined {
  const requestWithUser = request as Request & { user?: { id?: string } };
  return requestWithUser.user?.id;
}

function getConsentedGps(request: Request): SanitizedRequestContext['gps'] {
  if (sanitizeHeader(request.headers['x-gps-consent']) !== 'true') {
    return undefined;
  }

  const latitude = Number(sanitizeHeader(request.headers['x-gps-latitude']));
  const longitude = Number(sanitizeHeader(request.headers['x-gps-longitude']));

  if (!Number.isFinite(latitude) || !Number.isFinite(longitude)) {
    return undefined;
  }

  if (latitude < -90 || latitude > 90 || longitude < -180 || longitude > 180) {
    return undefined;
  }

  return { latitude, longitude };
}

function sanitizeHeader(value: string | string[] | undefined): string | undefined {
  const raw = Array.isArray(value) ? value[0] : value;
  return raw?.trim().slice(0, 512);
}
