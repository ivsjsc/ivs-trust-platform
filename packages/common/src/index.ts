import { randomBytes } from 'crypto';

export function canonicalJson(value: unknown): string {
  return JSON.stringify(normalizeCanonicalValue(value));
}

export function normalizeCanonicalValue(value: unknown): unknown {
  if (value === null || typeof value !== 'object') {
    return value;
  }

  if (Array.isArray(value)) {
    return value.map((item) => normalizeCanonicalValue(item));
  }

  return Object.keys(value)
    .filter((key) => (value as Record<string, unknown>)[key] !== undefined)
    .sort()
    .reduce<Record<string, unknown>>((acc, key) => {
      acc[key] = normalizeCanonicalValue((value as Record<string, unknown>)[key]);
      return acc;
    }, {});
}

export function generatePublicCode(prefix = 'qr'): string {
  return `${prefix}_${randomBytes(18).toString('base64url')}`;
}

export function isoTimestamp(value: Date | string | number): string {
  return new Date(value).toISOString();
}
