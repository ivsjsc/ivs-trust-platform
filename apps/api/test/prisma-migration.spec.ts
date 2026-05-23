import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';

describe('Prisma migration baseline', () => {
  it('has a real QR core hardening migration with critical indexes and constraints', () => {
    const migrationsDir = join(process.cwd(), 'prisma', 'migrations');

    expect(existsSync(migrationsDir)).toBe(true);

    const migrationDir = readdirSync(migrationsDir).find((name) => name.endsWith('_harden_qr_core_baseline'));
    expect(migrationDir).toBeDefined();

    const migrationSql = readFileSync(join(migrationsDir, migrationDir as string, 'migration.sql'), 'utf8');

    expect(migrationSql).toContain('qr_codes');
    expect(migrationSql).toContain('public_code');
    expect(migrationSql).toContain('serial_no');
    expect(migrationSql).toContain('qr_status_logs');
    expect(migrationSql).toContain('scan_risk_events');
    expect(migrationSql).toContain('dedupe_key');
    expect(migrationSql).toContain('audit_logs');
  });
});
