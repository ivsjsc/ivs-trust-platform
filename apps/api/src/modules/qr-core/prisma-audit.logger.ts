import { Injectable } from '@nestjs/common';
import type { AppendAuditLogInput, AuditLogEntry, AuditLogger } from '@ivs/audit-core';
import type { AuditLogRepository } from '@ivs/audit-core';

@Injectable()
export class PrismaAuditLogger implements AuditLogger {
  constructor(private readonly repository: AuditLogRepository) {}

  async append(input: AppendAuditLogInput): Promise<AuditLogEntry> {
    return this.repository.create(input);
  }
}
