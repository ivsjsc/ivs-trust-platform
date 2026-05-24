import { existsSync, readdirSync, readFileSync } from 'fs';
import { join } from 'path';
import { Reflector } from '@nestjs/core';
import { ExecutionContext, ForbiddenException, UnauthorizedException } from '@nestjs/common';
import { AdminGuard } from '../src/modules/admin/admin.guard';
import { RolesGuard, ROLES_KEY } from '@ivs/auth-core';
import { PUBLIC_ROUTE_KEY } from '@ivs/auth-core';
import type { AuthenticatedUser } from '@ivs/auth-core';

function makeMockContext(user?: AuthenticatedUser): ExecutionContext {
  const request = { user, header: () => undefined };
  return {
    switchToHttp: () => ({
      getRequest: () => request,
      getResponse: () => ({}),
      getNext: () => () => {},
    }),
    getHandler: () => () => {},
    getClass: () => class {},
    getType: () => 'http' as const,
    getArgs: () => [request],
    getArgByIndex: () => request,
    switchToRpc: () => ({} as any),
    switchToWs: () => ({} as any),
  } as unknown as ExecutionContext;
}

describe('Phase 8 migration existence', () => {
  it('migration 20260524173000_phase_8_admin_qr_auth_alert_resolution exists', () => {
    const migrationsDir = join(process.cwd(), 'prisma', 'migrations');
    expect(existsSync(migrationsDir)).toBe(true);

    const migrationDir = readdirSync(migrationsDir).find((name) =>
      name.includes('20260524173000_phase_8_admin_qr_auth_alert_resolution'),
    );
    expect(migrationDir).toBeDefined();

    const sql = readFileSync(join(migrationsDir, migrationDir!, 'migration.sql'), 'utf8');
    expect(sql).toContain('firebase_uid');
    expect(sql).toContain('ScanRiskEventStatus');
    expect(sql).toContain('resolved_at');
    expect(sql).toContain('resolved_by_id');
    expect(sql).toContain('resolution_note');
  });
});

describe('AdminGuard', () => {
  const guard = new AdminGuard();

  it('rejects unauthenticated request', () => {
    const ctx = makeMockContext(undefined);
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('rejects SELLER role', () => {
    const ctx = makeMockContext({
      userId: 'u1',
      firebaseUid: 'fb1',
      email: 'seller@test.com',
      roles: ['SELLER'],
      sellerId: 's1',
    });
    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('allows ADMIN role', () => {
    const ctx = makeMockContext({
      userId: 'u2',
      firebaseUid: 'fb2',
      email: 'admin@test.com',
      roles: ['ADMIN'],
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows OWNER role', () => {
    const ctx = makeMockContext({
      userId: 'u3',
      firebaseUid: 'fb3',
      email: 'owner@test.com',
      roles: ['OWNER'],
    });
    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('header spoofing cannot bypass auth (no user object)', () => {
    const request = {
      user: undefined,
      header: (name: string) => {
        if (name === 'x-admin-role') return 'admin';
        if (name === 'x-user-id') return 'spoofed';
        return undefined;
      },
    };
    const ctx = {
      switchToHttp: () => ({ getRequest: () => request }),
      getHandler: () => () => {},
      getClass: () => class {},
    } as unknown as ExecutionContext;

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });
});

describe('RolesGuard', () => {
  it('rejects user without required role', () => {
    const reflector = new Reflector();
    const guard = new RolesGuard(reflector);

    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
      if (key === PUBLIC_ROUTE_KEY) return false;
      if (key === ROLES_KEY) return ['ADMIN', 'OWNER'];
      return undefined;
    });

    const ctx = makeMockContext({
      userId: 'u1',
      firebaseUid: 'fb1',
      email: 'seller@test.com',
      roles: ['SELLER'],
      sellerId: 's1',
    });

    expect(() => guard.canActivate(ctx)).toThrow(ForbiddenException);
  });

  it('allows user with required role', () => {
    const reflector = new Reflector();
    const guard = new RolesGuard(reflector);

    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
      if (key === PUBLIC_ROUTE_KEY) return false;
      if (key === ROLES_KEY) return ['ADMIN', 'OWNER'];
      return undefined;
    });

    const ctx = makeMockContext({
      userId: 'u2',
      firebaseUid: 'fb2',
      email: 'admin@test.com',
      roles: ['ADMIN'],
    });

    expect(guard.canActivate(ctx)).toBe(true);
  });

  it('allows public routes without authentication', () => {
    const reflector = new Reflector();
    const guard = new RolesGuard(reflector);

    jest.spyOn(reflector, 'getAllAndOverride').mockImplementation((key: unknown) => {
      if (key === PUBLIC_ROUTE_KEY) return true;
      return undefined;
    });

    const ctx = makeMockContext(undefined);
    expect(guard.canActivate(ctx)).toBe(true);
  });
});

describe('request-context hardened auth', () => {
  beforeAll(() => {
    process.env.NODE_ENV = 'production';
    delete process.env.ALLOW_INSECURE_AUTH_HEADERS;
  });

  afterAll(() => {
    process.env.NODE_ENV = 'test';
  });

  // eslint-disable-next-line @typescript-eslint/no-require-imports
  const { getActorId, getOptionalSellerId, getAdminActorId } = require('../src/modules/common/request-context');

  it('getActorId throws in production without user', () => {
    const request = { user: undefined, header: () => undefined };
    expect(() => getActorId(request)).toThrow(UnauthorizedException);
  });

  it('getActorId returns userId from authenticated user', () => {
    const request = {
      user: { userId: 'real-user', firebaseUid: 'fb', email: 'e@t.com', roles: ['SELLER'] },
      header: (name: string) => name === 'x-user-id' ? 'spoofed' : undefined,
    };
    expect(getActorId(request)).toBe('real-user');
  });

  it('getActorId ignores spoofed x-user-id header in production', () => {
    const request = {
      user: undefined,
      header: (name: string) => name === 'x-user-id' ? 'spoofed' : undefined,
    };
    expect(() => getActorId(request)).toThrow(UnauthorizedException);
  });

  it('getOptionalSellerId returns sellerId from user', () => {
    const request = {
      user: { userId: 'u', sellerId: 'real-seller', roles: [] },
      header: (name: string) => name === 'x-seller-id' ? 'spoofed' : undefined,
    };
    expect(getOptionalSellerId(request)).toBe('real-seller');
  });

  it('getOptionalSellerId ignores spoofed x-seller-id header in production', () => {
    const request = {
      user: undefined,
      header: (name: string) => name === 'x-seller-id' ? 'spoofed' : undefined,
    };
    expect(getOptionalSellerId(request)).toBeUndefined();
  });

  it('getAdminActorId throws in production without user', () => {
    const request = { user: undefined, header: () => undefined };
    expect(() => getAdminActorId(request)).toThrow(UnauthorizedException);
  });
});

describe('Verify controller is public', () => {
  it('verify controller has @Public() decorator', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { VerifyController } = require('../src/modules/qr-core/verify.controller');
    const metadata = Reflect.getMetadata(PUBLIC_ROUTE_KEY, VerifyController);
    expect(metadata).toBe(true);
  });
});
