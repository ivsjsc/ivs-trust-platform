export interface AuditLogEntry {
  id?: string;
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

export interface AppendAuditLogInput extends Omit<AuditLogEntry, 'id' | 'createdAt'> {
  createdAt?: Date;
}

export type CreateAuditLogInput = AppendAuditLogInput;

export interface AuditLogger {
  append(input: AppendAuditLogInput): Promise<AuditLogEntry>;
}

export interface AuditLogRepository {
  create(input: CreateAuditLogInput): Promise<AuditLogEntry>;
  findMany(): Promise<AuditLogEntry[]>;
  findByEntity(entityType: string, entityId: string): Promise<AuditLogEntry[]>;
  findByActor(actorId: string): Promise<AuditLogEntry[]>;
  findById(id: string): Promise<AuditLogEntry | undefined>;
}

export class AuditLogService implements AuditLogger {
  constructor(private readonly repository: AuditLogRepository) {}

  async append(input: AppendAuditLogInput): Promise<AuditLogEntry> {
    return this.repository.create(input);
  }

  async findMany(): Promise<AuditLogEntry[]> {
    return this.repository.findMany();
  }

  async findByEntity(entityType: string, entityId: string): Promise<AuditLogEntry[]> {
    return this.repository.findByEntity(entityType, entityId);
  }

  async findByActor(actorId: string): Promise<AuditLogEntry[]> {
    return this.repository.findByActor(actorId);
  }

  async findById(id: string): Promise<AuditLogEntry | undefined> {
    return this.repository.findById(id);
  }
}

export class InMemoryAuditLogRepository implements AuditLogRepository {
  private readonly entries: AuditLogEntry[] = [];
  private sequence = 0;

  async create(input: CreateAuditLogInput): Promise<AuditLogEntry> {
    const entry: AuditLogEntry = Object.freeze({
      ...input,
      id: `audit_${++this.sequence}`,
      createdAt: input.createdAt ?? new Date()
    });
    this.entries.push(entry);
    return entry;
  }

  async findMany(): Promise<AuditLogEntry[]> {
    return [...this.entries];
  }

  async findByEntity(entityType: string, entityId: string): Promise<AuditLogEntry[]> {
    return this.entries.filter((entry) => entry.entityType === entityType && entry.entityId === entityId);
  }

  async findByActor(actorId: string): Promise<AuditLogEntry[]> {
    return this.entries.filter((entry) => entry.actorId === actorId);
  }

  async findById(id: string): Promise<AuditLogEntry | undefined> {
    return this.entries.find((entry) => entry.id === id);
  }
}

export class InMemoryAuditLogger implements AuditLogger {
  private readonly entries: AuditLogEntry[] = [];
  private sequence = 0;

  async append(input: AppendAuditLogInput): Promise<AuditLogEntry> {
    const entry: AuditLogEntry = {
      ...input,
      id: `audit_${++this.sequence}`,
      createdAt: input.createdAt ?? new Date()
    };
    this.entries.push(Object.freeze(entry));
    return entry;
  }

  all(): readonly AuditLogEntry[] {
    return this.entries;
  }
}
