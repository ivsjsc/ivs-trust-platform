import { Injectable } from '@nestjs/common';
import type { AppendAuditLogInput, AuditLogEntry, AuditLogger } from '@ivs/audit-core';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

@Injectable()
export class PrismaAuditLogger implements AuditLogger {
  constructor(private readonly prisma: PrismaService) {}

  async append(input: AppendAuditLogInput): Promise<AuditLogEntry> {
    const entry = await this.prisma.auditLog.create({
      data: {
        actorId: input.actorId,
        action: input.action,
        entityType: input.entityType,
        entityId: input.entityId,
        before: input.before as any,
        after: input.after as any,
        reason: input.reason,
        metadata: input.metadata as any,
        createdAt: input.createdAt
      }
    });

    return {
      actorId: entry.actorId ?? undefined,
      action: entry.action,
      entityType: entry.entityType,
      entityId: entry.entityId,
      before: asRecord(entry.before),
      after: asRecord(entry.after),
      reason: entry.reason ?? undefined,
      metadata: asRecord(entry.metadata),
      createdAt: entry.createdAt
    };
  }
}

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
}
