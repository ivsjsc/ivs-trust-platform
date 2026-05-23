import { AuditLogService, InMemoryAuditLogRepository } from './index';

describe('Audit append-only API', () => {
  it('does not expose mutation methods on the repository or service', () => {
    const repository = new InMemoryAuditLogRepository();
    const service = new AuditLogService(repository);

    for (const method of ['update', 'delete', 'deleteMany', 'upsert']) {
      expect(method in repository).toBe(false);
      expect(method in service).toBe(false);
    }
  });

  it('appends audit logs and reads them by supported find methods', async () => {
    const repository = new InMemoryAuditLogRepository();
    const service = new AuditLogService(repository);

    const entry = await service.append({
      actorId: 'admin_1',
      action: 'QR_BATCH_CREATED',
      entityType: 'qr_batch',
      entityId: 'batch_1',
      after: { status: 'CREATED' }
    });

    expect(entry.id).toBeDefined();
    await expect(service.findById(entry.id as string)).resolves.toMatchObject({ action: 'QR_BATCH_CREATED' });
    await expect(service.findByEntity('qr_batch', 'batch_1')).resolves.toHaveLength(1);
    await expect(service.findByActor('admin_1')).resolves.toHaveLength(1);
    await expect(service.findMany()).resolves.toHaveLength(1);
  });
});
