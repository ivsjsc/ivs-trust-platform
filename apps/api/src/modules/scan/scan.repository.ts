import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';
import type { PublicVerifyResult } from '@ivs/shared-types';
import { QrStatus } from '@ivs/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export const SCAN_LOG_REPOSITORY = Symbol('SCAN_LOG_REPOSITORY');

export interface ScanLogInput {
  qrCodeId?: string;
  publicCode?: string;
  result: PublicVerifyResult;
  qrStatus?: QrStatus;
  ipAddress?: string;
  ipHash?: string;
  deviceFingerprintHash?: string;
  userAgent?: string;
  userId?: string;
  gps?: {
    latitude: number;
    longitude: number;
  };
  scannedAt?: Date;
}

export interface ScanLogRecord extends ScanLogInput {
  id: string;
  ipHash: string;
  scannedAt: Date;
}

export interface ScanRiskEventInput {
  scanLogId: string;
  qrCodeId?: string;
  ruleCode: string;
  severity: string;
  message: string;
  dedupeKey?: string;
  metadata?: Record<string, unknown>;
}

export interface ScanRiskEventRecord extends ScanRiskEventInput {
  id: string;
  createdAt: Date;
}

export interface ScanLogRepository {
  append(input: ScanLogInput): Promise<ScanLogRecord>;
  countRecentByPublicCode(input: { publicCode: string; since: Date }): Promise<number>;
  appendRiskEvent(input: ScanRiskEventInput): Promise<ScanRiskEventRecord>;
}

export class InMemoryScanLogRepository implements ScanLogRepository {
  private readonly entries: ScanLogRecord[] = [];
  private readonly riskEvents: ScanRiskEventRecord[] = [];

  async append(input: ScanLogInput): Promise<ScanLogRecord> {
    const record: ScanLogRecord = {
      ...input,
      id: `scan_${this.entries.length + 1}`,
      ipHash: input.ipHash ?? hashForIndex(input.ipAddress ?? 'unknown'),
      scannedAt: input.scannedAt ?? new Date()
    };
    this.entries.push(Object.freeze(record));
    return record;
  }

  async countRecentByPublicCode(input: { publicCode: string; since: Date }): Promise<number> {
    return this.entries.filter(
      (entry) => entry.publicCode === input.publicCode && entry.scannedAt.getTime() >= input.since.getTime()
    ).length;
  }

  async appendRiskEvent(input: ScanRiskEventInput): Promise<ScanRiskEventRecord> {
    if (input.dedupeKey) {
      const existing = this.riskEvents.find((event) => event.dedupeKey === input.dedupeKey);

      if (existing) {
        return existing;
      }
    }

    const record = {
      ...input,
      id: `risk_${this.riskEvents.length + 1}`,
      createdAt: new Date()
    };
    this.riskEvents.push(Object.freeze(record));
    return record;
  }

  all(): readonly ScanLogRecord[] {
    return this.entries;
  }

  allRiskEvents(): readonly ScanRiskEventRecord[] {
    return this.riskEvents;
  }
}

export class PrismaScanLogRepository implements ScanLogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async append(input: ScanLogInput): Promise<ScanLogRecord> {
    const scannedAt = input.scannedAt ?? new Date();
    const ipHash = input.ipHash ?? hashForIndex(input.ipAddress ?? 'unknown');
    const row = await this.prisma.scanLog.create({
      data: {
        qrCodeId: input.qrCodeId,
        publicCode: input.publicCode,
        result: input.result,
        qrStatus: input.qrStatus as any,
        ipAddress: input.ipAddress,
        ipHash,
        deviceFingerprintHash: input.deviceFingerprintHash,
        userAgent: input.userAgent,
        userId: input.userId,
        gpsConsent: Boolean(input.gps),
        latitude: input.gps?.latitude,
        longitude: input.gps?.longitude,
        createdAt: scannedAt
      }
    });

    return {
      id: row.id,
      qrCodeId: row.qrCodeId ?? undefined,
      publicCode: row.publicCode ?? undefined,
      result: row.result as PublicVerifyResult,
      qrStatus: row.qrStatus as QrStatus | undefined,
      ipAddress: row.ipAddress ?? undefined,
      ipHash: row.ipHash,
      deviceFingerprintHash: row.deviceFingerprintHash ?? undefined,
      userAgent: row.userAgent ?? undefined,
      userId: row.userId ?? undefined,
      gps:
        row.latitude !== null && row.longitude !== null
          ? {
              latitude: Number(row.latitude),
              longitude: Number(row.longitude)
            }
          : undefined,
      scannedAt: row.createdAt
    };
  }

  async countRecentByPublicCode(input: { publicCode: string; since: Date }): Promise<number> {
    return this.prisma.scanLog.count({
      where: {
        publicCode: input.publicCode,
        createdAt: {
          gte: input.since
        }
      }
    });
  }

  async appendRiskEvent(input: ScanRiskEventInput): Promise<ScanRiskEventRecord> {
    try {
      const row = await this.prisma.scanRiskEvent.create({
        data: {
          scanLogId: input.scanLogId,
          qrCodeId: input.qrCodeId,
          ruleCode: input.ruleCode,
          severity: input.severity,
          message: input.message,
          dedupeKey: input.dedupeKey,
          metadata: input.metadata as any
        }
      });

      return toScanRiskEventRecord(row);
    } catch (error) {
      if (input.dedupeKey && isUniqueConstraintError(error)) {
        const existing = await this.prisma.scanRiskEvent.findUnique({
          where: { dedupeKey: input.dedupeKey }
        });

        if (existing) {
          return toScanRiskEventRecord(existing);
        }
      }

      throw error;
    }
  }
}

function hashForIndex(value: string): string {
  return createHash('sha256').update(value, 'utf8').digest('hex');
}

function toScanRiskEventRecord(row: {
  id: string;
  scanLogId: string;
  qrCodeId: string | null;
  ruleCode: string;
  severity: string;
  message: string;
  dedupeKey: string | null;
  metadata: unknown;
  createdAt: Date;
}): ScanRiskEventRecord {
  return {
    id: row.id,
    scanLogId: row.scanLogId,
    qrCodeId: row.qrCodeId ?? undefined,
    ruleCode: row.ruleCode,
    severity: row.severity,
    message: row.message,
    dedupeKey: row.dedupeKey ?? undefined,
    metadata: row.metadata as Record<string, unknown> | undefined,
    createdAt: row.createdAt
  };
}

function isUniqueConstraintError(error: unknown): boolean {
  return error instanceof Prisma.PrismaClientKnownRequestError && error.code === 'P2002';
}
