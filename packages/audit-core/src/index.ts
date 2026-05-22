export interface AuditLogEntry {
  actorId?: string;
  action: string;
  entityType: string;
  entityId: string;
  before?: Record<string, unknown>;
  after?: Record<string, unknown>;
  reason?: string;
  metadata?: Record<string, unknown>;
  createdAt: Date;
}

export interface AppendAuditLogInput extends Omit<AuditLogEntry, 'createdAt'> {
  createdAt?: Date;
}

export interface AuditLogger {
  append(input: AppendAuditLogInput): Promise<AuditLogEntry>;
}

export class InMemoryAuditLogger implements AuditLogger {
  private readonly entries: AuditLogEntry[] = [];

  async append(input: AppendAuditLogInput): Promise<AuditLogEntry> {
    const entry: AuditLogEntry = {
      ...input,
      createdAt: input.createdAt ?? new Date()
    };
    this.entries.push(Object.freeze(entry));
    return entry;
  }

  all(): readonly AuditLogEntry[] {
    return this.entries;
  }
}
