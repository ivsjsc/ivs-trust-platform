import type { PublicVerifyResult } from '@ivs/shared-types';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export const SCAN_LOG_REPOSITORY = Symbol('SCAN_LOG_REPOSITORY');

export interface ScanLogInput {
  publicCode?: string;
  result: PublicVerifyResult;
  ipAddress: string;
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
  scannedAt: Date;
}

export interface ScanLogRepository {
  append(input: ScanLogInput): Promise<ScanLogRecord>;
}

export class InMemoryScanLogRepository implements ScanLogRepository {
  private readonly entries: ScanLogRecord[] = [];

  async append(input: ScanLogInput): Promise<ScanLogRecord> {
    const record: ScanLogRecord = {
      ...input,
      id: `scan_${this.entries.length + 1}`,
      scannedAt: input.scannedAt ?? new Date()
    };
    this.entries.push(Object.freeze(record));
    return record;
  }

  all(): readonly ScanLogRecord[] {
    return this.entries;
  }
}

export class PrismaScanLogRepository implements ScanLogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async append(input: ScanLogInput): Promise<ScanLogRecord> {
    const scannedAt = input.scannedAt ?? new Date();
    const row = await this.prisma.scanLog.create({
      data: {
        publicCode: input.publicCode,
        result: input.result,
        ipAddress: input.ipAddress,
        userAgent: input.userAgent,
        userId: input.userId,
        gpsConsent: Boolean(input.gps),
        latitude: input.gps?.latitude,
        longitude: input.gps?.longitude,
        scannedAt
      }
    });

    return {
      id: row.id,
      publicCode: row.publicCode ?? undefined,
      result: row.result as PublicVerifyResult,
      ipAddress: row.ipAddress,
      userAgent: row.userAgent ?? undefined,
      userId: row.userId ?? undefined,
      gps:
        row.latitude !== null && row.longitude !== null
          ? {
              latitude: Number(row.latitude),
              longitude: Number(row.longitude)
            }
          : undefined,
      scannedAt: row.scannedAt
    };
  }
}
