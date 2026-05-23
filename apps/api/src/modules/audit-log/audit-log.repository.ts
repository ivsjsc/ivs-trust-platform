import type { AuditLogEntry, AuditLogRepository, CreateAuditLogInput } from '@ivs/audit-core';
import { PrismaService } from '../../infrastructure/prisma/prisma.service';

export class PrismaAuditLogRepository implements AuditLogRepository {
  constructor(private readonly prisma: PrismaService) {}

  async create(input: CreateAuditLogInput): Promise<AuditLogEntry> {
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

    return toAuditLogEntry(entry);
  }

  async findMany(): Promise<AuditLogEntry[]> {
    const entries = await this.prisma.auditLog.findMany({
      orderBy: { createdAt: 'desc' }
    });
    return entries.map(toAuditLogEntry);
  }

  async findByEntity(entityType: string, entityId: string): Promise<AuditLogEntry[]> {
    const entries = await this.prisma.auditLog.findMany({
      where: { entityType, entityId },
      orderBy: { createdAt: 'desc' }
    });
    return entries.map(toAuditLogEntry);
  }

  async findByActor(actorId: string): Promise<AuditLogEntry[]> {
    const entries = await this.prisma.auditLog.findMany({
      where: { actorId },
      orderBy: { createdAt: 'desc' }
    });
    return entries.map(toAuditLogEntry);
  }

  async findById(id: string): Promise<AuditLogEntry | undefined> {
    const entry = await this.prisma.auditLog.findUnique({ where: { id } });
    return entry ? toAuditLogEntry(entry) : undefined;
  }
}

function toAuditLogEntry(entry: {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string;
  entityId: string;
  before: unknown;
  after: unknown;
  reason: string | null;
  metadata: unknown;
  createdAt: Date;
}): AuditLogEntry {
  return {
    id: entry.id,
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

function asRecord(value: unknown): Record<string, unknown> | undefined {
  return value && typeof value === 'object' ? (value as Record<string, unknown>) : undefined;
}
